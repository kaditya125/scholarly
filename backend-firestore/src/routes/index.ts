import { Router } from 'express';
import questionsRoutes from './questions.routes';
import testsRoutes from './tests.routes';
import plannerRoutes from './planner.routes';
import leaderboardRoutes from './leaderboard.routes';
import discussionsRoutes from './discussions.routes';
import roomsRoutes from './rooms.routes';
import usersRoutes from './users.routes';
import authRoutes from './auth.routes';
import teacherRoutes from './teacher.routes';
import classesRoutes from './classes.routes';
import enrollmentsRoutes, { invitationsRouter } from './enrollments.routes';
import chatRoutes from './chat.routes';
import agentRoutes from './agent.routes';
import companionRoutes from './companion.routes';
import notebooksRoutes from './notebooks.routes';
import explorationRoutes from './exploration.routes';
import studyGroupsRoutes from './studyGroups.routes';
import publishedAssetsRoutes from './publishedAssets.routes';
import briefingRoutes from './briefing.routes';
import graphRoutes from './graph.routes';
import assetsRoutes from './assets.routes';
import feedbackRoutes from './feedback.routes';
import searchRoutes from './search.routes';
import enterpriseAdminRoutes from '../admin/routes/admin.routes';
import analyticsRoutes from './analytics.routes';

// Modern Routes
import baselineAssessmentRoutes from './baselineAssessment.routes';
import connectionsRoutes from './connections.routes';
import cronRoutes from './cron.routes';
import dmRoutes from './dm.routes';
import liveRoutes from './live.routes';
import documentsRoutes from './documents.routes';
import doubtsRoutes from './doubts.routes';
import mediaRoutes from './media.routes';
import notificationsRoutes from './notifications.routes';
import paymentsRoutes from './payments.routes';
import planningRoutes from './planning.routes';
import podcastsRoutes from './podcasts.routes';
import quizRoutes from './quiz.routes';
import scanRoutes from './scan.routes';
import trashRoutes from './trash.routes';
import uploadsRoutes from './uploads.routes';
import videoLessonRoutes from './video-lesson.routes';
import webhooksRoutes from './webhooks.routes';
import helpRoutes from './help.routes';
import srijyaRoutes from './srijya.routes';
import examRoutes from './exam.routes';
import examConfigRoutes from './examConfig.routes';
import coverageRoutes from './coverage.routes';
import learningStateRoutes from './learningState.routes';
import studyPlanRoutes from './studyPlan.routes';
import pyqRoutes from './pyq.routes';
import canonicalAssessmentRoutes from './canonicalAssessment.routes';
import automationRoutes from './automation.routes';
import contactRoutes from './contact.routes';
import savedMessageRoutes from './savedMessage.routes';
import policiesRoutes from './policies.routes';
import passportRoutes from './passport.routes';

const router = Router();

router.use('/policies', policiesRoutes);
router.use('/passport', passportRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/coverage', coverageRoutes);
// Gate 8 — the measured learning state. Read-only; see learningState.routes.
router.use('/learning-state', learningStateRoutes);
router.use('/study-plan', studyPlanRoutes);
router.use('/briefing', briefingRoutes);
router.use('/questions', questionsRoutes);
router.use('/tests', testsRoutes);
router.use('/planner', plannerRoutes);
router.use('/leaderboard', leaderboardRoutes);
router.use('/discussions', discussionsRoutes);
router.use('/rooms', roomsRoutes);
router.use('/users', usersRoutes);
router.use('/auth', authRoutes);
router.use('/teacher', teacherRoutes);
router.use('/classes', classesRoutes);
router.use('/enrollments', enrollmentsRoutes);
router.use('/invitations', invitationsRouter);
router.use('/chat', chatRoutes);
// Agent mode — every route 404s while AGENT_MODE_ENABLED is off.
router.use('/agent', agentRoutes);
router.use('/chat', feedbackRoutes);
router.use('/search', searchRoutes);
router.use('/companion', companionRoutes);
// Before notebooksRoutes so '/exploration/search' is never read as a notebook id.
router.use('/notebooks', explorationRoutes);
router.use('/notebooks', notebooksRoutes);
router.use('/notebooks', graphRoutes);
router.use('/notebooks', assetsRoutes);
router.use('/study-groups', studyGroupsRoutes);
router.use('/explore', publishedAssetsRoutes);
router.use('/admin', enterpriseAdminRoutes);

// Mount Modern Routes
router.use('/baseline-assessment', baselineAssessmentRoutes);
router.use('/connections', connectionsRoutes);
router.use('/cron', cronRoutes);
router.use('/dm', dmRoutes);
router.use('/live', liveRoutes);
router.use('/documents', documentsRoutes);
router.use('/doubts', doubtsRoutes);
router.use('/media', mediaRoutes);
router.use('/notifications', notificationsRoutes);
router.use('/payments', paymentsRoutes);
router.use('/', paymentsRoutes);
router.use('/planning', planningRoutes);
router.use('/podcasts', podcastsRoutes);
router.use('/quiz', quizRoutes);
router.use('/saved-messages', savedMessageRoutes);
router.use('/scan', scanRoutes);
router.use('/trash', trashRoutes);
router.use('/uploads', uploadsRoutes);
router.use('/video-lesson', videoLessonRoutes);
router.use('/webhooks', webhooksRoutes);
router.use('/help', helpRoutes);
// Public assistant for the Srijya corporate site. Separate from /help, which
// serves Sadhya's helpdesk.
router.use('/srijya', srijyaRoutes);
router.use('/exams', examRoutes);
router.use('/exam-config', examConfigRoutes);
router.use('/pyq', pyqRoutes);
// J.7.1 — the only syllabus-backed assessment surface. See canonicalAssessment.routes.
router.use('/assessment', canonicalAssessmentRoutes);
router.use('/automations', automationRoutes);
router.use('/contact', contactRoutes);

export default router;
