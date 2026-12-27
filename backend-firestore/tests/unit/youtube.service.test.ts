const mockEnv: Record<string, string | undefined> = {
  YOUTUBE_API_KEY: undefined,
};

jest.mock('../../src/config/env', () => ({
  env: mockEnv,
}));

jest.mock('firebase-admin/firestore', () => ({
  getFirestore: jest.fn(),
}));

import { fetchEducationalVideos } from '../../src/services/youtube.service';

describe('youtube.service', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    mockEnv.YOUTUBE_API_KEY = undefined;
    jest.restoreAllMocks();
  });

  it('returns [] without calling fetch when YOUTUBE_API_KEY is unset', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as any;
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

    const result = await fetchEducationalVideos('Kinematics', 'Physics');

    expect(result).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('YOUTUBE_API_KEY is not configured'));
  });

  it('uses env.YOUTUBE_API_KEY and maps valid video items safely', async () => {
    mockEnv.YOUTUBE_API_KEY = 'fake-test-key-value';
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        items: [
          {
            id: { videoId: 'abc123' },
            snippet: {
              title: 'Kinematics Basics',
              thumbnails: { high: { url: 'https://img.youtube.com/vi/abc123/hqdefault.jpg' } },
              channelTitle: 'EduChannel',
              publishedAt: '2026-01-01T00:00:00Z',
            },
          },
          { id: {}, snippet: {} },
        ],
      }),
    });
    global.fetch = fetchMock as any;

    const result = await fetchEducationalVideos('Kinematics', 'Physics');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('key=fake-test-key-value');
    expect(result).toEqual([
      {
        id: 'abc123',
        title: 'Kinematics Basics',
        thumbnailUrl: 'https://img.youtube.com/vi/abc123/hqdefault.jpg',
        channelTitle: 'EduChannel',
        publishedAt: '2026-01-01T00:00:00Z',
      },
    ]);
  });

  it('returns [] and logs status only (not key/body) on HTTP error', async () => {
    mockEnv.YOUTUBE_API_KEY = 'fake-test-key-value';
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 403 }) as any;
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const result = await fetchEducationalVideos('Algebra', 'Maths');

    expect(result).toEqual([]);
    expect(errSpy).toHaveBeenCalledWith('[YouTube] API Error (HTTP 403)');
    expect(String(errSpy.mock.calls[0][0])).not.toContain('fake-test-key-value');
  });
});
