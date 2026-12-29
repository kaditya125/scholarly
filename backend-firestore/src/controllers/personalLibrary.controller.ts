import { NextFunction, Request, Response } from 'express';
import { personalLibraryService } from '../services/library/personalLibrary.service';

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 120) : undefined);
const whole = (v: unknown) => {
  const n = parseInt(String(v ?? ''), 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

export const personalLibraryController = {
  /** GET /documents/library */
  async getLibrary(req: Request, res: Response, next: NextFunction) {
    try {
      const uid = req.user?.uid;
      if (!uid) return res.status(401).json({ error: 'unauthenticated' });
      res.set('Cache-Control', 'private, no-store');
      return res.json(await personalLibraryService.overview(uid));
    } catch (error) {
      return next(error);
    }
  },

  /** GET /documents/library/chapters?q= */
  async getChapters(req: Request, res: Response, next: NextFunction) {
    try {
      const uid = req.user?.uid;
      if (!uid) return res.status(401).json({ error: 'unauthenticated' });
      const q = text(req.query.q);
      res.set('Cache-Control', 'private, no-store');
      return res.json({ chapters: q && q.length > 1 ? await personalLibraryService.chapters(uid, q) : [] });
    } catch (error) {
      return next(error);
    }
  },

  /** GET /documents/library/papers?year=&subject=&language=&q=&page=&pageSize= */
  async getPapers(req: Request, res: Response, next: NextFunction) {
    try {
      const uid = req.user?.uid;
      if (!uid) return res.status(401).json({ error: 'unauthenticated' });
      const { year, subject, language, q, page, pageSize } = req.query;
      res.set('Cache-Control', 'private, no-store');
      return res.json(await personalLibraryService.papersPage(
        uid,
        { year: whole(year), subject: text(subject), language: text(language), q: text(q) },
        whole(page) ?? 1,
        whole(pageSize) ?? 24,
      ));
    } catch (error) {
      return next(error);
    }
  },
};
