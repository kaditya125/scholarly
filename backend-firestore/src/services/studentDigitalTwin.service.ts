import { db } from '../config/firebase';
import type { StudentDigitalTwin, StudyPlanDay } from '../types/studentDigitalTwin.types';
import type { BaselineAnalysis } from './assessment/baseline/analysis';

export class StudentDigitalTwinService {
  /**
   * Retrieves the student digital twin for a user from Firestore.
   */
  async getDigitalTwin(userId: string): Promise<StudentDigitalTwin | null> {
    try {
      const docRef = db.collection('users').doc(userId).collection('profile').doc('studentDigitalTwin');
      const docSnap = await docRef.get();
      if (!docSnap.exists) return null;
      return docSnap.data() as StudentDigitalTwin;
    } catch (error) {
      console.warn(`StudentDigitalTwinService: Failed to fetch digital twin for ${userId}`, error);
      return null;
    }
  }

  /**
   * Incremental real-time update to the Digital Twin from any platform event
   * (e.g. after a Practice Test, AI Tutor Chat, Notebook generation, Flashcard review).
   */
  async updateDigitalTwinIncremental(
    userId: string,
    patch: Partial<StudentDigitalTwin>,
    sourceEvent: string
  ): Promise<StudentDigitalTwin | null> {
    try {
      const current = await this.getDigitalTwin(userId);
      const docRef = db.collection('users').doc(userId).collection('profile').doc('studentDigitalTwin');

      const updatedVersion = (current?.version || 0) + 1;
      const updated: Partial<StudentDigitalTwin> = {
        ...current,
        ...patch,
        userId,
        updatedAt: Date.now(),
        version: updatedVersion,
      };

      await docRef.set(updated, { merge: true });
      console.log(`🧠 Updated Student Digital Twin v${updatedVersion} for user ${userId} via ${sourceEvent}`);
      return updated as StudentDigitalTwin;
    } catch (error) {
      console.error(`Failed to incrementally update Digital Twin for ${userId}:`, error);
      return null;
    }
  }

  /**
   * Writes the twin from a finished baseline, using measured values only.
   *
   * A model used to write this record: mastery figures, a "learner persona", behavioural scores and
   * an expected exam score, all from one short test, with CBSE, Class 10 and a 95% target filled in
   * when the profile was silent. None of that was measured. What the answers show is now recorded,
   * and what they can't show stays null, which every reader already treats as "not known yet".
   */
  async saveMeasuredTwin(
    userId: string,
    profile: any,
    session: { analysis: BaselineAnalysis; responses: Array<{ timeTakenSeconds: number }>; examName: string; completedAt: number },
  ): Promise<StudentDigitalTwin> {
    const a = session.analysis;
    const tested = a.topics.filter((t) => t.answers >= 2);
    const times = session.responses.map((r) => r.timeTakenSeconds).filter((t) => t > 0);
    const twin: StudentDigitalTwin = {
      userId,
      updatedAt: Date.now(),
      version: 1,
      academicProfile: {
        ...(profile?.board ? { board: profile.board } : {}),
        ...(profile?.classLevel ? { classLevel: profile.classLevel } : {}),
        ...(profile?.stream ? { stream: profile.stream } : {}),
        targetExam: session.examName,
        ...(profile?.target ? { targetScore: profile.target } : {}),
        ...(profile?.targetYear ? { targetYear: profile.targetYear } : {}),
        subjects: a.subjects.map((s) => s.subject),
        weakAreas: a.topics.filter((t) => t.status === 'weak').map((t) => t.topic),
        strongAreas: a.topics.filter((t) => t.status === 'strong').map((t) => t.topic),
      },
      // A 20-question check says nothing reliable about an exam score, rank or readiness.
      overallReadinessScore: null,
      predictions: null,
      confidenceProfile: null,
      behavioralProfile: null,
      learnerPersona: null,
      subjectMastery: Object.fromEntries(a.subjects.filter((s) => s.estimate != null).map((s) => [s.subject, s.estimate as number])),
      topicMastery: Object.fromEntries(tested.map((t) => [t.topic, Math.round((t.correct / t.answers) * 100)])),
      knowledgeGraph: Object.fromEntries(tested.map((t) => {
        const id = `${t.subjectId}-${t.topic}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        return [id, {
          conceptId: id, conceptName: t.topic, subject: t.subject, topic: t.topic, dependencyWeight: 0.5, masteryScore: Math.round((t.correct / t.answers) * 100),
          status: t.status === 'weak' ? ('weak' as const) : ('learning' as const),
        }];
      })),
      firstWeekRoadmap: firstWeek(a, Number(profile?.dailyStudyHours) || 0),
      latestAssessmentSummary: {
        totalQuestions: a.asked, correctAnswers: a.correct, accuracyPercentage: a.accuracyPct ?? 0,
        avgTimePerQuestionSec: times.length ? Math.round(times.reduce((x, y) => x + y, 0) / times.length) : 0,
        completedAt: session.completedAt,
      },
    };
    await db.collection('users').doc(userId).collection('profile').doc('studentDigitalTwin').set(twin);
    return twin;
  }
}

/** One gap a day, in priority order, sized to the time the student said they have. */
function firstWeek(a: BaselineAnalysis, hoursPerDay: number): StudyPlanDay[] {
  const minutes = Math.max(30, Math.min(120, Math.round((hoursPerDay || 1) * 60)));
  const share = (part: number) => Math.max(10, Math.round((minutes * part) / 5) * 5);
  return a.priorities.slice(0, 7).map((p, i) => ({
    day: i + 1,
    title: p.topic,
    focusSubject: p.subject,
    activities: [
      { type: 'tutor' as const, title: `Go over ${p.topic}`, durationMins: share(0.5), targetConcept: p.topic },
      { type: 'quiz' as const, title: `Practise ${p.topic}`, durationMins: share(0.5), targetConcept: p.topic },
    ],
  }));
}

export const studentDigitalTwinService = new StudentDigitalTwinService();
