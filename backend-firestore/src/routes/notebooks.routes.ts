import { Router } from 'express';
import { notebookController } from '../controllers/notebook.controller';
import { requireAuth } from '../middlewares/auth';
import multer from 'multer';
import { sourceController } from '../controllers/source.controller';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } }); // 50MB limit

router.use(requireAuth);

// Notebook CRUD
router.get('/', notebookController.getNotebooks);
router.post('/', notebookController.createNotebook);
router.get('/:id', notebookController.getNotebook);
router.put('/:id', notebookController.updateNotebook);
router.delete('/:id', notebookController.deleteNotebook);
router.post('/:id/share', notebookController.shareNotebook);
router.post('/:id/share-link', notebookController.generateShareLink);

// Sources
router.get('/:id/sources', notebookController.getSources);
router.post('/:id/sources', upload.single('file'), sourceController.uploadSource);
router.get('/:id/sources/:sourceId/file', sourceController.downloadSource);
router.delete('/:id/sources/:sourceId', sourceController.deleteSource);

// Timeline & Assets
router.get('/:id/timeline', notebookController.getTimeline);
router.get('/:id/assets', notebookController.getAssets);

// Knowledge Graph handled by graph.routes.ts

export default router;
