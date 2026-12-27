import { getFirestore } from 'firebase-admin/firestore';
import { env } from '../config/env';

export interface YouTubeVideo {
  id: string;
  title: string;
  thumbnailUrl: string;
  channelTitle: string;
  publishedAt: string;
}

export async function fetchEducationalVideos(topic: string, subject: string): Promise<YouTubeVideo[]> {
  const apiKey = env.YOUTUBE_API_KEY?.trim();
  if (!apiKey) {
    console.warn('[YouTube] YOUTUBE_API_KEY is not configured — skipping YouTube lookup.');
    return [];
  }

  try {
    const params = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      q: `${topic} ${subject} NCERT explained Khan Academy Crash Course`,
      key: apiKey,
      maxResults: '3',
      relevanceLanguage: 'en',
    });
    const url = `https://www.googleapis.com/youtube/v3/search?${params.toString()}`;

    const response = await fetch(url);
    if (!response.ok) {
      console.error(`[YouTube] API Error (HTTP ${response.status})`);
      return [];
    }

    const data = (await response.json()) as { items?: any[] };
    if (!Array.isArray(data?.items)) {
      return [];
    }

    return data.items
      .filter((item) => Boolean(item?.id?.videoId && item?.snippet?.title))
      .map((item) => ({
        id: item.id.videoId,
        title: item.snippet.title,
        thumbnailUrl: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.default?.url || '',
        channelTitle: item.snippet.channelTitle || '',
        publishedAt: item.snippet.publishedAt || '',
      }));
  } catch (error) {
    console.error('[YouTube] Failed to fetch YouTube videos:', (error as Error)?.message || error);
    return [];
  }
}

export async function populateYouTubeAssets(notebookId: string, title: string, subject: string) {
  const db = getFirestore();
  console.log(`[YouTube] Fetching videos for: "${title}" (subject: ${subject})`);
  const videos = await fetchEducationalVideos(title, subject);
  
  if (videos.length > 0) {
    const assetTitle = `${title} - Verified Videos`;
    console.log(`[YouTube] Found ${videos.length} videos for "${title}", storing with title: "${assetTitle}"`);
    await db.collection('notebooks').doc(notebookId).collection('assets').add({
      notebookId,
      type: 'YOUTUBE_LINKS',
      title: assetTitle,
      content: { videos },
      createdAt: Date.now(),
    });
    console.log(`[YouTube] Successfully stored ${videos.length} videos for "${title}"`);
  } else {
    console.log(`[YouTube] No videos found for "${title}"`);
  }
}
