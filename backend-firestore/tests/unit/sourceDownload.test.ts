import { Readable } from 'stream';
import type { AddressInfo } from 'net';
import type { Server } from 'http';

const mockGetNotebook = jest.fn();
const mockGetSource = jest.fn();
const mockFile = jest.fn();
let mockUid: string | null = 'owner';

jest.mock('../../src/config/env', () => ({ env: { FIREBASE_STORAGE_BUCKET: 'b' } }));
jest.mock('../../src/config/firebase', () => ({
  firebaseApp: { storage: () => ({ bucket: () => ({ file: mockFile }) }) },
}));
jest.mock('../../src/repositories/notebook.repository', () => ({ notebookRepository: { getNotebook: mockGetNotebook } }));
jest.mock('../../src/repositories/source.repository', () => ({ sourceRepository: { getSource: mockGetSource } }));
jest.mock('../../src/services/source.service', () => ({ sourceService: {} }));
jest.mock('../../src/services/notebookSharing.service', () => ({ NotebookSharingService: jest.fn() }));
jest.mock('../../src/middlewares/auth', () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!mockUid) return res.status(401).json({ error: 'Unauthorized' });
    req.user = { uid: mockUid };
    next();
  },
}));

import express from 'express';
import notebooksRoutes from '../../src/routes/notebooks.routes';
import { ownedStoragePath } from '../../src/services/sourceDownload.service';

const PATH = 'users/owner/uploads/nb1/original/s1-notes.pdf';
let server: Server;
let base = '';

beforeAll((done) => {
  const app = express();
  app.use('/notebooks', notebooksRoutes);
  server = app.listen(0, '127.0.0.1', () => {
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    done();
  });
});
afterAll((done) => { server.close(() => done()); });

const stored = (stream: () => Readable, size = 9) => ({
  exists: async () => [true],
  getMetadata: async () => [{ size: String(size), contentType: 'application/pdf' }],
  createReadStream: stream,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockUid = 'owner';
  mockGetNotebook.mockImplementation(async (uid: string) => (uid === 'owner' || uid === 'viewer' ? { id: 'nb1' } : null));
  mockGetSource.mockResolvedValue({ id: 's1', originalName: 'भौतिकी notes.pdf', storagePath: PATH });
  mockFile.mockImplementation(() => stored(() => Readable.from([Buffer.from('%PDF-data')])));
});

const get = () => fetch(`${base}/notebooks/nb1/sources/s1/file`);

describe('GET /notebooks/:id/sources/:sourceId/file', () => {
  it.each(['owner', 'viewer'])('sends the file to a notebook %s as an attachment', async (uid) => {
    mockUid = uid;
    const res = await get();
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('%PDF-data');
    expect(mockFile).toHaveBeenCalledWith(PATH);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-length')).toBe('9');
    expect(res.headers.get('content-disposition')).toContain("attachment; ");
    expect(res.headers.get('content-disposition')).toContain(encodeURIComponent('भौतिकी'));
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cache-control')).toBe('private, no-store');
  });

  it('refuses signed-out visitors and non-members before reading the source', async () => {
    mockUid = null;
    expect((await get()).status).toBe(401);
    mockUid = 'stranger';
    expect((await get()).status).toBe(403);
    expect(mockGetSource).not.toHaveBeenCalled();
    expect(mockFile).not.toHaveBeenCalled();
  });

  it("does not open another student's file named by a source record", async () => {
    mockGetSource.mockResolvedValue({ id: 's1', storagePath: 'users/victim/uploads/nb9/original/s1-private.pdf' });
    expect((await get()).status).toBe(404);
    expect(mockFile).not.toHaveBeenCalled();
  });

  it('returns 404 when the source, its path or the stored file is missing', async () => {
    mockGetSource.mockResolvedValueOnce(null);
    expect((await get()).status).toBe(404);
    mockGetSource.mockResolvedValueOnce({ id: 's1' });
    expect((await get()).status).toBe(404);
    mockFile.mockReturnValueOnce({ exists: async () => [false] });
    expect((await get()).status).toBe(404);
  });

  it('reports a storage or database failure as 502, not as refused access', async () => {
    mockFile.mockReturnValueOnce({ exists: async () => { throw new Error('storage down'); } });
    const res = await get();
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Could not download the file' });
    mockGetNotebook.mockRejectedValueOnce(new Error('db down'));
    expect((await get()).status).toBe(502);
  });

  it('never presents a half-sent file as complete', async () => {
    mockFile.mockImplementation(() => stored(() => Readable.from((async function* () {
      yield Buffer.from('%PDF');
      await new Promise((r) => setTimeout(r, 50));
      throw new Error('storage dropped');
    })())));
    await expect(get().then((r) => r.text())).rejects.toThrow();
  });
});

describe('ownedStoragePath', () => {
  it('accepts every upload layout in use and the gs:// form', () => {
    expect(ownedStoragePath({ gcsPath: 'gs://b/users/u/notebooks/nb1/s1/f.pdf' }, 'nb1')).toBe('users/u/notebooks/nb1/s1/f.pdf');
    expect(ownedStoragePath({ storagePath: PATH }, 'nb1')).toBe(PATH);
    expect(ownedStoragePath({ gcsPath: `gs://b/${PATH}` }, 'nb1')).toBe(PATH);
    expect(ownedStoragePath({ storagePath: 'users/u/pipeline/nb1/original/s_f.pdf' }, 'nb1')).toBe('users/u/pipeline/nb1/original/s_f.pdf');
  });

  it.each([
    '', 'agent_uploads/victim/x.json', 'users/v/uploads/nb2/original/f.pdf', 'users/v/private/nb1/original/f.pdf', 'users/v/notebooks/nb2/s1/f.pdf',
    'users/v/uploads/nb1/original/', 'users/v/uploads/nb1/original/../f.pdf', 'x/users/v/uploads/nb1/original/f.pdf',
  ])('rejects %p', (storagePath) => {
    expect(ownedStoragePath({ storagePath }, 'nb1')).toBeNull();
  });
});
