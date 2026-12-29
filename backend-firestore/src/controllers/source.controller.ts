import { Request, Response } from 'express';
import { pipeline } from 'stream/promises';
import { sourceService } from '../services/source.service';
import { sourceDownloadService, SourceDownloadError } from '../services/sourceDownload.service';
import { logger } from '../utils/logger';

export class SourceController {
  /** Streams a source's original file, always as a download rather than something the browser opens. */
  async downloadSource(req: Request, res: Response) {
    const userId = req.user?.uid;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const { id: notebookId, sourceId } = req.params;
    try {
      const file = await sourceDownloadService.open(notebookId, sourceId, userId);
      res.attachment(file.filename);
      res.setHeader('Content-Type', file.contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      if (file.size) res.setHeader('Content-Length', String(file.size));
      // pipeline also stops the storage read when the student cancels.
      await pipeline(file.stream, res);
    } catch (error: any) {
      // Already streaming, or the connection is gone: cutting it off is the only honest signal left.
      if (res.headersSent || res.destroyed) {
        res.destroy();
        return;
      }
      for (const name of ['Content-Disposition', 'Content-Length', 'Content-Type']) res.removeHeader(name);
      if (error instanceof SourceDownloadError) return res.status(error.status).json({ error: error.message });
      logger.error('[SourceDownload] failed', { notebookId, sourceId, error: error?.message });
      res.status(502).json({ error: 'Could not download the file' });
    }
  }

  async uploadSource(req: Request, res: Response) {
    try {
      const userId = req.user?.uid;
      const { id: notebookId } = req.params;
      const file = req.file;

      if (!userId) return res.status(401).json({ error: 'Unauthorized' });
      if (!file) return res.status(400).json({ error: 'No file uploaded' });

      const source = await sourceService.processUpload(notebookId, userId, file);
      res.status(201).json(source);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  async deleteSource(req: Request, res: Response) {
    try {
      const userId = req.user?.uid;
      if (!userId) return res.status(401).json({ error: 'Unauthorized' });

      const { id: notebookId, sourceId } = req.params;
      await sourceService.deleteSource(notebookId, sourceId, userId);
      res.json({ success: true });
    } catch (error: any) {
      if (error.message === 'Forbidden') return res.status(403).json({ error: 'Forbidden' });
      res.status(500).json({ error: error.message });
    }
  }
}

export const sourceController = new SourceController();
