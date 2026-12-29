import { db } from '../config/firebase';
import { StudentProfile } from '../types/studentContext.types';
import { GeminiProvider } from './ai/gemini.provider';
import { studentGoalService } from './studentGoal.service';
import {
  chosenSubjects, configForProfile, getExamConfig, matchSubjects, missingFields, selectionLabels, selectionsForProfile, withDefaults,
} from './exam/onboardingConfig';

export class ProfileValidationError extends Error {
  public readonly statusCode = 400;
  public readonly field: string;

  constructor(message: string, field = 'goal') {
    super(message);
    this.name = 'ProfileValidationError';
    this.field = field;
  }
}

const EXAM_KEYS = ['examId', 'goal', 'targetExam', 'examSelections', 'subjects', 'classLevel', 'board', 'stream'] as const;

/**
 * Makes the exam part of a profile agree with the central exam configuration: the exam's own
 * structure answers, its own subjects, and no school board on a recruitment exam.
 *
 * `strict` is for finishing onboarding. It reports what is missing. Autosaves drop what doesn't fit.
 * An exam the configuration doesn't know is left exactly as it is, so older profiles keep working.
 */
export function alignWithExam(existing: Partial<StudentProfile>, patch: Partial<StudentProfile>, strict: boolean): Partial<StudentProfile> {
  const examChoice = patch.examId ?? patch.goal ?? patch.targetExam;
  const config = getExamConfig(examChoice) ?? (examChoice === undefined ? configForProfile(existing) : null);
  if (!config) return examChoice === undefined ? patch : { ...patch, examId: '', examSelections: {}, examDetail: '', syllabusVersion: '' };

  const sameExam = configForProfile(existing)?.examId === config.examId;
  const before: Record<string, string> = { ...(sameExam ? existing.examSelections : {}) };
  const newClass = /class\s*\d+/i.test(`${patch.classLevel ?? ''} ${patch.goal ?? ''}`);
  // The flat fields are older names for the same answers. When one is sent, it is the newer answer.
  if (newClass) delete before.classLevel;
  if (patch.board) delete before.board;
  if (patch.stream) delete before.stream;
  const merged = {
    ...(sameExam ? existing : {}), ...(newClass && !patch.classLevel ? { classLevel: '' } : {}), ...patch,
    examSelections: { ...before, ...patch.examSelections },
  };
  const answered = selectionsForProfile(config, merged as any);
  const selections = withDefaults(config, answered);
  const missing = missingFields(config, selections);
  // Only an app that knows the configuration can be asked for its answers.
  const knowsConfig = Boolean(patch.examId || existing.examId);
  if (strict && knowsConfig && missing.length) throw new ProfileValidationError(`${missing[0].label} Please choose one to continue.`, `examSelections.${missing[0].key}`);
  if (strict && selections.language1 && selections.language1 === selections.language2) {
    throw new ProfileValidationError('Language I and Language II must be different.', 'examSelections.language2');
  }

  const names = patch.subjects ?? existing.subjects;
  const { kept, dropped } = matchSubjects(config, selections, names);
  if (strict && patch.subjects && knowsConfig && dropped.length) {
    throw new ProfileValidationError(`${dropped[0]} isn’t part of ${config.shortName} for the choices you made.`, 'subjects');
  }
  if (config.maxSubjects && kept.length > config.maxSubjects) {
    throw new ProfileValidationError(`${config.shortName} allows up to ${config.maxSubjects} subjects.`, 'subjects');
  }
  // An older app can't answer a new structure question, so its subjects are kept as sent.
  const subjects = missing.length && !knowsConfig ? (names ?? [])
    : kept.length || !missing.length ? chosenSubjects(config, selections, kept).map((s) => s.name) : [];
  if (strict && knowsConfig && config.subjects.length && !subjects.length) throw new ProfileValidationError('Choose at least one subject.', 'subjects');

  const label = (key: string) => config.structure.fields.find((f) => f.key === key)?.options.find((o) => o.id === selections[key])?.label ?? '';
  // "Class 10" says more than "School" to everything that reads the goal as text.
  const goal = config.examId === 'SCHOOL' ? label('classLevel') || String(patch.goal || existing.goal || config.goal) : config.goal;
  return {
    ...patch,
    examId: config.examId, goal, targetExam: goal as StudentProfile['targetExam'], examSelections: selections,
    examDetail: selectionLabels(config, selections).join(' · '), syllabusVersion: config.syllabus.version, subjects,
    board: label('board'), classLevel: label('classLevel'), stream: label('stream'),
    ...(sameExam ? {} : { target: patch.target ?? '', targetKind: patch.targetKind ?? '' }),
  };
}

/**
 * UserProfileService
 * 
 * Persists and retrieves the student's onboarding profile from Firestore.
 * Collection path: users/{userId}/profile/onboarding
 */
export class UserProfileService {
  private llmProvider: GeminiProvider;

  constructor() {
    this.llmProvider = new GeminiProvider();
  }

  /**
   * Retrieve the student's onboarding profile.
   */
  async getProfile(userId: string): Promise<StudentProfile | null> {
    try {
      const doc = await db.collection('users').doc(userId).collection('profile').doc('onboarding').get();
      if (doc.exists) {
        return doc.data() as StudentProfile;
      }
      return null;
    } catch (e) {
      console.error('Failed to get user profile:', e);
      return null;
    }
  }

  /**
   * Update the student's onboarding profile.
   */
  async updateProfile(userId: string, requested: Partial<StudentProfile>, markComplete = false): Promise<StudentProfile | null> {
    try {
      const existing = (await this.getProfile(userId)) || ({} as Partial<StudentProfile>);
      const touchesExam = markComplete || EXAM_KEYS.some((k) => requested[k] !== undefined);
      const patch = touchesExam ? alignWithExam(existing, requested, markComplete) : requested;
      const merged: Partial<StudentProfile> = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      if (markComplete) {
        const primaryGoal = String(merged.goal || merged.targetExam || '').trim();
        if (!primaryGoal) {
          throw new ProfileValidationError(
            'Please choose your primary exam or goal before completing onboarding.',
            'goal',
          );
        }
        if (!merged.goal) merged.goal = primaryGoal;
        if (!merged.targetExam) merged.targetExam = primaryGoal;
        merged.isComplete = true;
        merged.onboardedAt = merged.onboardedAt || new Date().toISOString();
      }
      await db.collection('users').doc(userId).collection('profile').doc('onboarding').set(
        merged,
        // Whole fields, so an answer that no longer applies doesn't linger inside examSelections.
        { mergeFields: Object.keys(merged).filter((k) => (merged as any)[k] !== undefined && (merged as any)[k] !== (existing as any)[k]) }
      );

      // Only invalidate an UNSUBMITTED baseline session when exam/goal/subjects actually changed.
      // Never delete a completed/submitted baseline assessment during profile or Settings edits.
      const examChanged =
        (patch.targetExam !== undefined && patch.targetExam !== existing.targetExam) ||
        (patch.goal !== undefined && patch.goal !== existing.goal) ||
        (patch.subjects !== undefined &&
          JSON.stringify(patch.subjects) !== JSON.stringify(existing.subjects)) ||
        (patch.examSelections !== undefined && existing.examSelections !== undefined &&
          JSON.stringify(Object.entries(patch.examSelections).sort()) !== JSON.stringify(Object.entries(existing.examSelections).sort()));

      if (examChanged) {
        const sessionRef = db
          .collection('users')
          .doc(userId)
          .collection('assessments')
          .doc('baselineSession');
        const sessionSnap = await sessionRef.get().catch(() => null);
        const sessionData = sessionSnap?.exists ? sessionSnap.data() : null;
        const isAlreadySubmitted =
          Boolean(sessionData?.isSubmitted) || sessionData?.submissionState === 'COMPLETED';
        if (sessionSnap?.exists && !isAlreadySubmitted) {
          await sessionRef.delete().catch(() => {});
        }
      }

      // A rank or score meant for another exam, or replaced by "just qualify", is no longer the target.
      const movedExam = Boolean(existing.examId && patch.examId !== undefined && patch.examId !== existing.examId);
      if ((movedExam || patch.targetKind === 'qualify') && (await studentGoalService.getGoal(userId))) {
        await studentGoalService.closeGoal(userId, 'ABANDONED');
      }

      return merged as StudentProfile;
    } catch (e) {
      console.error('Failed to update user profile:', e);
      throw e;
    }
  }

  /**
   * Save or update the student's onboarding profile.
   */
  async saveProfile(userId: string, profile: Partial<StudentProfile>): Promise<void> {
    try {
      await db.collection('users').doc(userId).collection('profile').doc('onboarding').set(
        {
          ...profile,
          onboardedAt: profile.onboardedAt || new Date().toISOString(),
          isComplete: profile.isComplete ?? true,
        },
        { merge: true }
      );
    } catch (e) {
      console.error('Failed to save user profile:', e);
    }
  }

  /**
   * Check if the user has completed onboarding (has a profile with targetExam).
   */
  async isOnboarded(userId: string): Promise<boolean> {
    const profile = await this.getProfile(userId);
    return !!(profile && profile.targetExam && profile.isComplete);
  }

  /**
   * Analyze an AI conversation response to extract onboarding profile data.
   * 
   * This is called after onboarding conversations to automatically persist
   * profile data revealed by the student (exam name, target year, etc.).
   */
  async extractProfileFromConversation(userId: string, userMessage: string, aiResponse: string): Promise<void> {
    try {
      const currentProfile = await this.getProfile(userId);

      const prompt = `Analyze this conversation between a student and Sadhya AI.
      
Student: "${userMessage}"
AI: "${aiResponse}"

Extract any onboarding profile information the student revealed. Return a JSON object with ONLY the fields that were clearly mentioned. Use these exact field names:

{
  "targetExam": "exact exam name if mentioned (e.g., SSC CGL, UPSC CSE, JEE Main, NEET UG, Bihar TRE PRT)",
  "targetYear": "year if mentioned (e.g., 2026, 2027)",
  "dailyStudyHours": number if mentioned,
  "preferredLanguage": "language if mentioned (English, Hindi, Hinglish)",
  "preparationLevel": "beginner or intermediate or advanced if mentioned",
  "subjects": ["array", "of", "subjects"] if mentioned,
  "weakAreas": ["array", "of", "weak", "topics"] if mentioned
}

Rules:
- Only include fields that the student CLEARLY mentioned. Do NOT guess.
- If nothing relevant was mentioned, return: {}
- Return ONLY the JSON object, nothing else.`;

      const result = await this.llmProvider.generateResponse([
        { role: 'user', content: prompt, timestamp: Date.now() }
      ] as any);

      // Parse the JSON response
      const jsonMatch = result.reply.match(/\{[\s\S]*\}/);
      if (!jsonMatch) return;

      const extracted = JSON.parse(jsonMatch[0]);

      // Only fill fields that are NOT already explicitly set on the student profile.
      // Casual mentions of other exams/years in chat must never overwrite onboarding choices.
      const cleanExtracted: Partial<StudentProfile> = {};
      if (extracted.targetExam && !currentProfile?.targetExam) cleanExtracted.targetExam = extracted.targetExam;
      if (extracted.targetYear && !currentProfile?.targetYear) cleanExtracted.targetYear = String(extracted.targetYear);
      if (extracted.dailyStudyHours && !currentProfile?.dailyStudyHours) cleanExtracted.dailyStudyHours = extracted.dailyStudyHours;
      if (extracted.preferredLanguage && !currentProfile?.preferredLanguage) cleanExtracted.preferredLanguage = extracted.preferredLanguage;
      if (extracted.preparationLevel && !currentProfile?.preparationLevel) cleanExtracted.preparationLevel = extracted.preparationLevel;
      if (extracted.subjects && extracted.subjects.length > 0 && (!currentProfile?.subjects || currentProfile.subjects.length === 0)) {
        cleanExtracted.subjects = extracted.subjects;
      }
      if (extracted.weakAreas && extracted.weakAreas.length > 0 && (!currentProfile?.weakAreas || currentProfile.weakAreas.length === 0)) {
        cleanExtracted.weakAreas = extracted.weakAreas;
      }

      // Only save if we actually extracted something
      if (Object.keys(cleanExtracted).length > 0) {
        const hasExam = cleanExtracted.targetExam || currentProfile?.targetExam;
        cleanExtracted.isComplete = currentProfile?.isComplete ?? Boolean(hasExam);

        await this.saveProfile(userId, cleanExtracted);
        console.log(`📝 Extracted missing profile fields for ${userId}:`, cleanExtracted);
      }
    } catch (e) {
      console.error('Failed to extract profile from conversation:', e);
    }
  }
}

export const userProfileService = new UserProfileService();
