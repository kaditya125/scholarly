import { Request, Response, NextFunction } from 'express';
import { AdaptiveGenerationError } from '../services/adaptiveCat.service';
import { BaselineRequestError, baselineAssessmentService } from '../services/baselineAssessment.service';
import { studentDigitalTwinService } from '../services/studentDigitalTwin.service';

export class BaselineAssessmentController {
  private run = (fn: (userId: string, body: any) => Promise<unknown>) => async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await fn(req.params.userId, req.body ?? {}));
    } catch (error) {
      if (error instanceof BaselineRequestError || error instanceof AdaptiveGenerationError) {
        return res.status(error.status).json({ error: error.message, code: error.code });
      }
      next(error);
    }
  };

  /** GET /plan/:userId: what the check would cover, or why there isn't one. */
  public getPlan = this.run((userId) => baselineAssessmentService.getPlan(userId));
  /** GET /start/:userId: start, or resume at the open question. */
  public startOrResume = this.run((userId) => baselineAssessmentService.startOrResumeAssessment(userId));
  /** POST /answer/:userId: save one answer and get the next question. */
  public answer = this.run((userId, body) => baselineAssessmentService.answerQuestion(userId, body));
  /** POST /submit/:userId: mark the saved answers. The request body is ignored. */
  public submitAssessment = this.run((userId) => baselineAssessmentService.submitAssessment(userId));
  /** GET /report/:userId */
  public getReport = this.run((userId) => baselineAssessmentService.getReport(userId));
  /** POST /reset/:userId */
  public resetAssessment = this.run((userId) => baselineAssessmentService.resetAssessment(userId));
  /** POST /next-batch/:userId: only an app opened before this version calls it. */
  public retiredNextBatch = (_req: Request, res: Response) => {
    res.status(410).json({ error: 'This check has been updated. Please reload the page to continue.', code: 'RELOAD_REQUIRED' });
  };

  /**
   * GET /api/assessment/baseline/digital-twin/:userId
   * Retrieves the current Student Digital Twin for a user.
   */
  public getDigitalTwin = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req.params;
      const digitalTwin = await studentDigitalTwinService.getDigitalTwin(userId);
      res.json(digitalTwin || {});
    } catch (error) {
      next(error);
    }
  };
}

export const baselineAssessmentController = new BaselineAssessmentController();
