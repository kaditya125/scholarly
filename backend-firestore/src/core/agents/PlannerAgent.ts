import { IAIProvider } from '../interfaces/IAIProvider';
import { container, TOKENS } from '../di/container';
import { StudyGoal, ExamBlueprint, DailyTask, Timetable } from '../../types';

export class PlannerAgent {
  private get aiProvider(): IAIProvider {
    return container.resolve<IAIProvider>(TOKENS.AIProvider);
  }

  private isOffExamContent(targetExam: string, schedule: Record<string, DailyTask[]>): boolean {
    const examLower = targetExam.toLowerCase();
    const isMedicalOrEng = /\b(neet|jee|medical|engineering|iit)\b/.test(examLower);
    if (!isMedicalOrEng) return false;
    const forbidden = /\b(polity|indian polity|history|modern history|geography|economy|upsc|cse|current affairs|ethics|gs\s*paper)\b/i;
    const texts = Object.values(schedule).flat().map((t) => `${t.title || ''} ${t.chapter || ''} ${t.topic || ''}`);
    const badHits = texts.filter((txt) => forbidden.test(txt)).length;
    return texts.length > 0 && badHits >= Math.ceil(texts.length / 3);
  }

  async generatePlan(
    goal: StudyGoal,
    blueprint: ExamBlueprint | null,
    weakTopics: string[] = []
  ): Promise<Record<string, DailyTask[]>> {
    const todayIso = new Date().toISOString().slice(0, 10);
    const futureDates: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(`${todayIso}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + i);
      futureDates.push(d.toISOString().slice(0, 10));
    }
    const examPatternNote = /neet/i.test(goal.targetExam)
      ? 'NEET UG Pattern: 180 questions, +4 correct / -1 incorrect. Weight heavily toward Biology (~50%), Physics (~25%), Chemistry (~25%). NEVER include UPSC/Polity/History/Geography/Economy.'
      : /jee/i.test(goal.targetExam)
        ? 'JEE Pattern: Physics, Chemistry, Mathematics only. NEVER include UPSC/Polity/History/Biology.'
        : `Strictly cover ONLY subjects relevant to ${goal.targetExam}: ${goal.subjects.join(', ')}.`;

    const prompt = `You are an expert AI Study Planner for Indian competitive exams. Generate a 7-day study schedule strictly tailored to the student's REAL exam, dates, study hours, and weak topics.

TODAY'S DATE (authoritative): ${todayIso}
EXACT 7 DATE KEYS TO USE: ${futureDates.join(', ')}
Target Exam: ${goal.targetExam}
Exam Date / Target: ${goal.examDate}
Subjects: ${goal.subjects.join(', ')}
Weekly Study Hours: ${goal.weeklyHours} (~${Math.max(1, Math.round(goal.weeklyHours / 7))} hrs/day)
Planning Mode: ${goal.planningMode}
Measured Weak Topics to Prioritize First: ${weakTopics.length > 0 ? weakTopics.join(', ') : 'None recorded yet (cover foundational high-weightage syllabus topics)'}
Blueprint: ${blueprint ? JSON.stringify(blueprint) : 'None provided'}

CRITICAL RULES:
- ${examPatternNote}
- Use ONLY the exact date keys: ${futureDates.join(', ')}. NEVER output dates in 2024 or any past year.
- Every task must match ${goal.targetExam} and the student's selected subjects.
- Output MUST be raw valid JSON matching Record<string, DailyTask[]>.
DailyTask structure: { id, title, type: 'read'|'quiz'|'revision'|'practice_test'|'break', chapter, topic, blueprintNodeId (optional), estimatedMinutes, completed: false, priority: 'high'|'medium'|'low' }.
Do not include markdown code fences, just raw JSON.`;

    const response = await this.aiProvider.generateResponse([{ role: 'user', content: prompt }]);
    let raw = (response.reply || '').replace(/```json/gi, '').replace(/```/g, '').trim();
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start >= 0 && end > start) raw = raw.slice(start, end + 1);

    const parsed = JSON.parse(raw) as Record<string, DailyTask[]>;
    if (!parsed || typeof parsed !== 'object' || Object.keys(parsed).length === 0) {
      throw new Error('Planner generated an empty schedule. Please try again.');
    }

    // Re-key any unexpected/past date keys sequentially onto real future dates starting todayIso
    // so students never see outdated years like 2024.
    const validEntries = Object.entries(parsed).filter(([, tasks]) => Array.isArray(tasks));
    if (validEntries.length === 0) {
      throw new Error('Planner did not return valid daily tasks. Please try again.');
    }
    const normalized: Record<string, DailyTask[]> = {};
    validEntries.forEach(([dateKey, tasks], idx) => {
      const safeKey = dateKey >= todayIso && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)
        ? dateKey
        : futureDates[idx % futureDates.length];
      normalized[safeKey] = [
        ...(normalized[safeKey] || []),
        ...tasks.map((t, ti) => ({
          ...t,
          id: t.id || `task_${safeKey}_${ti}`,
          completed: Boolean(t.completed),
        })),
      ];
    });

    if (this.isOffExamContent(goal.targetExam, normalized)) {
      throw new Error(`Planner produced off-exam content for ${goal.targetExam}. Please retry.`);
    }

    return normalized;
  }

  async rebalancePlan(timetable: Timetable, missedTasks: DailyTask[]): Promise<Record<string, DailyTask[]>> {
    const prompt = `You are an expert AI Study Planner. A user has missed some tasks in their schedule, and we need to rebalance the remaining days.

Current Timetable (Remaining Days): ${JSON.stringify(timetable.schedule)}
Missed Tasks to Reintegrate: ${JSON.stringify(missedTasks)}

Please merge the missed tasks into the upcoming days logically without overloading the user. Ensure no single day exceeds reasonable study hours. 
Return the updated schedule as a JSON object of type Record<string, DailyTask[]>. 
Do not include markdown blocks, just raw JSON.`;

    const response = await this.aiProvider.generateResponse([{ role: 'user', content: prompt }]);
    try {
      const parsed = JSON.parse(response.reply.replace(/```json/g, '').replace(/```/g, '').trim());
      return parsed as Record<string, DailyTask[]>;
    } catch (error) {
      console.error("Failed to parse AI rebalance output:", error);
      return timetable.schedule;
    }
  }

  async recoverMissedTasks(tasks: DailyTask[]): Promise<DailyTask[]> {
     const prompt = `Analyze these missed tasks and determine a recovery strategy. Consolidate them or break them down if necessary.
Missed Tasks: ${JSON.stringify(tasks)}

Return an array of DailyTask[] in JSON format representing the optimized recovery tasks. Set priority to 'high' for critical topics.
Do not include markdown blocks, just raw JSON.`;

    const response = await this.aiProvider.generateResponse([{ role: 'user', content: prompt }]);
    try {
      const parsed = JSON.parse(response.reply.replace(/```json/g, '').replace(/```/g, '').trim());
      return parsed as DailyTask[];
    } catch (error) {
      console.error("Failed to parse AI recovery output:", error);
      return tasks;
    }
  }
}
