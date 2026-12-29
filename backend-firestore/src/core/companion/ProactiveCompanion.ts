import { container, TOKENS } from '../di/container';
import { IMemoryProvider } from '../interfaces/IMemoryProvider';
import { notificationService } from '../../services/notification/notification.service';
import { UserProfileService } from '../../services/userProfile.service';
import { examDateFor } from '../../services/companion/companionBrief.service';

/** Days before an exam worth a reminder. Naming the days, not a range, keeps it from repeating nightly. */
const COUNTDOWN_DAYS = [45, 30, 14, 7, 3, 1, 0];

export interface CompanionTriggerResult {
  userId: string;
  triggered: boolean;
  action?: 'REVISION_REMINDER' | 'BURNOUT_WARNING' | 'PRACTICE_TEST_RECOMMENDED' | 'WEAK_TOPIC_ALERT' | 'STREAK_BROKEN' | 'EXAM_COUNTDOWN';
  message?: string;
}

export class ProactiveCompanion {
  private profileService: UserProfileService;

  constructor() {
    this.profileService = new UserProfileService();
  }

  /**
   * Analyzes a user's learning metrics and profile to decide if a proactive intervention is needed.
   * This would typically be triggered by a nightly CRON job.
   */
  async evaluateUser(userId: string): Promise<CompanionTriggerResult> {
    const memoryProvider = container.resolve<IMemoryProvider>(TOKENS.MemoryProvider);
    const metrics = await memoryProvider.getLearningAnalytics(userId);
    const profile = await this.profileService.getProfile(userId);

    const examName = profile?.targetExam || 'your exam';

    // 1. Exam countdown, from a date somebody really set: the official notice or the student's own
    // target. It used to count down to 1 January of the target year, a date no exam is held on.
    const examDate = await examDateFor(userId, profile).catch(() => null);
    const days = examDate?.daysRemaining ?? null;
    if (examDate && days !== null && COUNTDOWN_DAYS.includes(days)) {
      const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
      const subject = examDate.status === 'OFFICIAL' ? `${examName}${examDate.stage ? ` ${examDate.stage}` : ''} is ${when}`
        : examDate.status === 'TENTATIVE' ? `${examName} may be ${when} (tentative date, please check the official notice)`
        : `The exam date you set for ${examName} is ${when}`;
      return this.triggerAction(userId, 'EXAM_COUNTDOWN',
        `${subject}. A good time to revise the important topics and try a previous-year paper.`);
    }

    // 2. Burnout Detection (High time spent, low retention/consistency)
    if (metrics.timeSpentLearningMinutes > 300 && metrics.retentionScore < 0.4) {
      return this.triggerAction(userId, 'BURNOUT_WARNING', 
        `You've been studying hard for ${examName}, but your retention seems to be dropping. Taking a short break is scientifically proven to help memory consolidation! The Pomodoro technique (25 min study + 5 min break) can help. Let's resume fresh tomorrow. 💪`);
    }

    // 3. Revision Schedule (Based on Spaced Repetition logic)
    if (metrics.timeSpentLearningMinutes > 120 && metrics.revisionFrequency < 1) {
       return this.triggerAction(userId, 'REVISION_REMINDER', 
        `You've learned a lot of new concepts for ${examName} recently, but haven't revised them. Spaced repetition is the #1 technique for long-term memory. Would you like me to generate a quick 5-question recap quiz to strengthen your retention? 🧠`);
    }

    // 4. Practice Test Recommendation (High mastery on current topics)
    if (metrics.masteryPercentage > 85) {
       return this.triggerAction(userId, 'PRACTICE_TEST_RECOMMENDED',
        `You're mastering your ${examName} preparation topics! 🏆 I think you're ready for a full-length practice test. Simulating exam conditions will help you manage time pressure and build confidence. Want me to set one up?`);
    }

    // 5. Weak Topic Alert (if weak topics haven't been revised recently)
    if (metrics.questionAccuracy < 50 && metrics.questionAccuracy > 0) {
      return this.triggerAction(userId, 'WEAK_TOPIC_ALERT',
        `Your recent quiz accuracy for ${examName} preparation is ${Math.round(metrics.questionAccuracy)}%. I've identified some weak areas that need attention. Would you like me to create a focused revision session on your challenging topics? 🎯`);
    }

    // 6. Study Streak Broken (consistency score dropped significantly)
    if (metrics.studyConsistencyScore < 30 && metrics.timeSpentLearningMinutes > 0) {
      return this.triggerAction(userId, 'STREAK_BROKEN',
        `It looks like your study routine for ${examName} has been inconsistent lately. Consistency beats intensity in competitive exam preparation. Even 30 minutes of focused study daily can make a huge difference. Let's get back on track! 📅`);
    }

    // No action needed
    return { userId, triggered: false };
  }

  private async triggerAction(userId: string, action: CompanionTriggerResult['action'], message: string): Promise<CompanionTriggerResult> {
    // In a real system, this might push a notification to FCM (Firebase Cloud Messaging),
    // send an email, or insert an unread message into their chat history.
    
    await notificationService.notifyInApp({
      userId,
      category: 'recommendation',
      type: 'PROACTIVE_COMPANION',
      title: 'A suggestion from your study companion',
      body: message,
      priority: 'medium',
      actionUrl: '/chat',
      metadata: { action },
    });

    return { userId, triggered: true, action, message };
  }
}

export const proactiveCompanion = new ProactiveCompanion();
