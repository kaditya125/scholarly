import { Router, type Request, type Response } from 'express';
import { examCatalogue, getExamConfig, publicConfig } from '../services/exam/onboardingConfig';

/** The exam catalogue onboarding and Settings are drawn from. Public facts about exams, no student data. */
const router = Router();

router.get('/', (_req: Request, res: Response) => {
  res.set('Cache-Control', 'public, max-age=300').json(examCatalogue());
});

router.get('/:examId', (req: Request, res: Response) => {
  const config = getExamConfig(req.params.examId);
  if (!config) return res.status(404).json({ error: 'We don’t know that exam yet.' });
  res.set('Cache-Control', 'public, max-age=300').json(publicConfig(config));
});

export default router;
