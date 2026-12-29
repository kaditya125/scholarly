/** Profile photo upload: what is stored, and what everyone else sees. */
import sharp from 'sharp';

const saved: any[] = [];
let metadata: any;
const file = {
  getMetadata: jest.fn(async () => { if (!metadata) throw new Error('404'); return [{ metadata }]; }),
  save: jest.fn(async (buf: Buffer, opts: any) => { saved.push({ buf, opts }); }),
};
const bucketFile = jest.fn((_p: string) => file);
const userSet = jest.fn(async (_d: any, _o: any) => undefined);
const updateUser = jest.fn(async (_uid: string, _p: any) => undefined);
const syncDirectory = jest.fn(async (_uid: string) => undefined);

jest.mock('../../src/config/firebase', () => ({
  firebaseApp: { storage: () => ({ bucket: () => ({ name: 'b', file: (p: string) => bucketFile(p) }) }) },
  auth: { updateUser: (uid: string, p: any) => updateUser(uid, p) },
  db: { collection: () => ({ doc: () => ({ set: (d: any, o: any) => userSet(d, o) }) }) },
}));
jest.mock('../../src/services/connection.service', () => ({ connectionService: { syncDirectory: (uid: string) => syncDirectory(uid) } }));

import { AvatarError, saveAvatar } from '../../src/services/avatar.service';

const png = (w: number, h: number) =>
  sharp({ create: { width: w, height: h, channels: 4, background: { r: 200, g: 0, b: 0, alpha: 0.5 } } }).withExif({ IFD0: { Copyright: 'secret' } }).png().toBuffer();

beforeEach(() => { saved.length = 0; metadata = undefined; jest.clearAllMocks(); });

it('stores a small JPEG without metadata and updates the account, profile and directory', async () => {
  const url = await saveAvatar('alice', await png(1200, 600));
  expect(bucketFile).toHaveBeenCalledWith('public/avatars/alice/avatar.jpg');
  const info = await sharp(saved[0].buf).metadata();
  expect(info).toMatchObject({ format: 'jpeg', width: 512, height: 256 });
  expect(info.exif).toBeUndefined();
  const token = saved[0].opts.metadata.metadata.firebaseStorageDownloadTokens;
  expect(url).toContain(`/o/public%2Favatars%2Falice%2Favatar.jpg?alt=media&token=${token}&v=`);
  expect(updateUser).toHaveBeenCalledWith('alice', { photoURL: url });
  expect(userSet).toHaveBeenCalledWith(expect.objectContaining({ photoURL: url }), { merge: true });
  expect(syncDirectory).toHaveBeenCalledWith('alice');
});

it('keeps the link token on replacement so older copies of the link still work', async () => {
  metadata = { firebaseStorageDownloadTokens: 'keep-me' };
  expect(await saveAvatar('alice', await png(10, 10))).toContain('token=keep-me&');
});

it('refuses a file that is not an image and changes nothing', async () => {
  await expect(saveAvatar('alice', Buffer.from('<script>alert(1)</script>'))).rejects.toMatchObject({ status: 400 });
  await expect(saveAvatar('alice', Buffer.from('x'))).rejects.toBeInstanceOf(AvatarError);
  expect(file.save).not.toHaveBeenCalled();
  expect(updateUser).not.toHaveBeenCalled();
});

it('still succeeds if only the directory copy fails', async () => {
  syncDirectory.mockRejectedValueOnce(new Error('down'));
  await expect(saveAvatar('alice', await png(10, 10))).resolves.toContain('avatar.jpg');
});
