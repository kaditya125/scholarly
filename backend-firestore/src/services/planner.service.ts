import { PlannerRepository } from '../repositories/planner.repository';
import { StudyGoal, Timetable, DailyTask } from '../types';
import { PlannerAgent } from '../core/agents/PlannerAgent';
import { userProfileService } from './userProfile.service';
import { notifyPlanReady } from './notification/eventNotifications';

export class PlannerService {
  private repository = new PlannerRepository();
  private agent = new PlannerAgent();

  async createGoalAndGenerateTimetable(userId: string, goalData: Omit<StudyGoal, 'id' | 'userId' | 'createdAt'>): Promise<{ goal: StudyGoal, timetable: Timetable }> {
    const profile = await userProfileService.getProfile(userId);
    const canonicalExam = (goalData.targetExam && goalData.targetExam.trim())
      || profile?.targetExam
      || profile?.goal
      || '';
    if (!canonicalExam) {
      throw new Error('Please set your target exam in your profile before generating a study plan.');
    }

    const defaultSubjectsForExam = (exam: string): string[] => {
      const low = exam.toLowerCase();
      if (low.includes('neet')) return ['Biology', 'Physics', 'Chemistry'];
      if (low.includes('jee')) return ['Physics', 'Chemistry', 'Mathematics'];
      if (low.includes('ssc') || low.includes('rail') || low.includes('rrb')) {
        return ['Quantitative Aptitude', 'Reasoning', 'English', 'General Awareness'];
      }
      if (low.includes('bank') || low.includes('ibps') || low.includes('sbi')) {
        return ['Quantitative Aptitude', 'Reasoning', 'English', 'Banking Awareness'];
      }
      return profile?.subjects?.length ? profile.subjects : ['Core Syllabus'];
    };

    const canonicalSubjects = Array.isArray(goalData.subjects) && goalData.subjects.length > 0
      ? goalData.subjects
      : (profile?.subjects?.length ? profile.subjects : defaultSubjectsForExam(canonicalExam));

    const canonicalWeeklyHours = Number(goalData.weeklyHours) > 0
      ? Number(goalData.weeklyHours)
      : Math.max(7, Math.round((Number(profile?.dailyStudyHours) || 3) * 7));

    // Measured gaps from the baseline come first, but only when it was taken for this profile's exam.
    const baseline = profile?.baselineSummary;
    const baselineGaps = baseline?.examId && baseline.examId === profile?.examId ? (baseline.priorities ?? []).map((p) => p.topic) : [];
    const weakTopics = [...new Set([...baselineGaps, ...(Array.isArray(profile?.weakAreas) ? profile!.weakAreas : [])])];

    const nowMs = Date.now();
    const fallbackExamDate = (() => {
      const yr = Number(profile?.targetYear);
      const d = new Date();
      if (Number.isFinite(yr) && yr >= d.getFullYear()) return `${yr}-05-01`;
      d.setDate(d.getDate() + 90);
      return d.toISOString().slice(0, 10);
    })();

    const goal = await this.repository.createGoal({
      ...goalData,
      targetExam: canonicalExam,
      subjects: canonicalSubjects,
      weeklyHours: canonicalWeeklyHours,
      examDate: goalData.examDate && goalData.examDate >= new Date().toISOString().slice(0, 10)
        ? goalData.examDate
        : fallbackExamDate,
      userId,
      createdAt: nowMs,
    });

    const schedule = await this.agent.generatePlan(goal, null, weakTopics);

    const today = new Date();
    const endDate = new Date(today);
    endDate.setDate(endDate.getDate() + 7);

    const timetableData: Omit<Timetable, 'id'> = {
      userId,
      goalId: goal.id,
      targetExam: canonicalExam,
      startDate: today.toISOString(),
      endDate: endDate.toISOString(),
      schedule,
      lastAdaptedAt: nowMs
    } as any;

    const savedTimetable = await this.repository.upsertTimetable(userId, timetableData as any, false);
    if (goal.id) void notifyPlanReady(userId, goal.id, canonicalExam, Object.values(schedule).reduce((n, tasks) => n + tasks.filter((t) => (t.type as string) !== 'break').length, 0));

    return { goal, timetable: savedTimetable };
  }

  async getTimetable(userId: string): Promise<Timetable | null> {
    return this.repository.getTimetableByUserId(userId);
  }

  async markTaskCompleted(userId: string, date: string, taskId: string): Promise<Timetable | null> {
    const timetable = await this.repository.getTimetableByUserId(userId);
    if (!timetable) return null;

    const dayTasks = timetable.schedule[date];
    if (dayTasks) {
      const task = dayTasks.find(t => t.id === taskId);
      if (task) {
        task.completed = true;

        if (task.type === 'revision' || task.type === 'quiz') {
          console.log(`[Knowledge Graph] Mock updating mastery metric for node: ${task.blueprintNodeId || task.topic || 'unknown'} (Task Type: ${task.type})`);
        }
      }
    }

    await this.repository.upsertTimetable(userId, timetable as any);
    return timetable;
  }

  async addTask(userId: string, date: string, task: DailyTask): Promise<Timetable | null> {
    const timetable = await this.repository.getTimetableByUserId(userId);
    if (!timetable) return null;
    
    if (!timetable.schedule[date]) {
      timetable.schedule[date] = [];
    }
    timetable.schedule[date].push(task);
    
    await this.repository.upsertTimetable(userId, timetable as any);
    return timetable;
  }

  // Hook triggered when user misses tasks or fails a quiz
  async adaptRebalanceTimetable(userId: string): Promise<Timetable | null> {
    const timetable = await this.repository.getTimetableByUserId(userId);
    if (!timetable) return null;

    // Find uncompleted tasks in the past
    const missedTasks: DailyTask[] = [];
    const todayStr = new Date().toISOString().split('T')[0];

    for (const [date, tasks] of Object.entries(timetable.schedule)) {
      if (date < todayStr) {
        const uncompleted = tasks.filter(t => !t.completed);
        missedTasks.push(...uncompleted);
      }
    }

    if (missedTasks.length > 0) {
      // Burnout Detection
      if (missedTasks.length > 5) {
        console.log(`[Burnout Detection] User ${userId} has missed ${missedTasks.length} tasks. Injecting a break.`);
        const breakTask: DailyTask = {
          id: `break_${Date.now()}`,
          title: 'Take a Rest',
          type: 'break',
          chapter: '',
          topic: 'Mental Health',
          estimatedMinutes: 60,
          completed: false,
          priority: 'high'
        };
        // Inject break today
        if (!timetable.schedule[todayStr]) {
          timetable.schedule[todayStr] = [];
        }
        timetable.schedule[todayStr].unshift(breakTask);
      }

      // Rebalance plan using PlannerAgent
      const newSchedule = await this.agent.rebalancePlan(timetable, missedTasks);
      
      // Update timetable schedule
      timetable.schedule = newSchedule;
    }

    timetable.lastAdaptedAt = Date.now();
    
    await this.repository.upsertTimetable(userId, timetable as any);
    return timetable;
  }
}
