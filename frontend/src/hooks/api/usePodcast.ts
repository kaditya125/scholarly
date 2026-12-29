import { useState, useEffect } from 'react';
import { PodcastMetadata } from '../../types';
import { api } from '../../lib/api/client';
import { podcastsApi } from '../../lib/api/podcasts';
import { isPodcastInProgress } from '../../lib/podcastStatus';

const POLL_MS = 5_000;

export function usePodcast(notebookId: string, podcastId: string) {
  const [metadata, setMetadata] = useState<PodcastMetadata | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!podcastId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Right after "generate" the job may not have started its record yet, so keep looking for a while.
    let waitsLeft = attempt > 0 ? 24 : 0;
    let errorsLeft = 5;

    const load = async () => {
      let again = false;
      try {
        const next = await podcastsApi.get(podcastId);
        if (cancelled) return;
        setMetadata(next);
        setError(null);
        again = isPodcastInProgress(next?.status) || (next?.status === 'PENDING' && waitsLeft-- > 0);
      } catch (err: any) {
        if (cancelled) return;
        if (err?.response?.status === 404) {
          setMetadata(null); // no audio has been generated for this item yet
          again = waitsLeft-- > 0;
        } else {
          setError(err?.message || 'Could not load the podcast');
          again = errorsLeft-- > 0;
        }
      }
      setLoading(false);
      if (again) timer = setTimeout(load, POLL_MS);
    };

    if (attempt === 0) setLoading(true);
    void load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [podcastId, attempt]);

  const generateAudio = async () => {
    try {
      // Prefer the notebook-scoped legacy route when a notebook is available.
      // For topic / prompt / weak-topic podcasts there is no notebook, so the
      // legacy URL becomes `/notebooks//assets/:id/podcast` and 404s. In that
      // case fall back to /podcasts/generate with the same params the source
      // episode was created from — that path handles every source kind.
      if (notebookId && notebookId.trim().length > 0) {
        await api.post(`/notebooks/${notebookId}/assets/${podcastId}/podcast`);
        setAttempt((n) => n + 1);
        return;
      }
      const source = (metadata as any)?.sourceKind === 'topic' || (metadata as any)?.sourceKind === 'prompt'
        ? { kind: (metadata as any).sourceKind, prompt: metadata?.title || metadata?.description || '' }
        : { kind: 'topic' as const, topic: metadata?.title || metadata?.description || '' };
      await api.post('/podcasts/generate', {
        source,
        type: (metadata as any)?.type || 'custom',
        durationMinutes: (metadata as any)?.duration
          ? Math.max(1, Math.round(((metadata as any).duration) / 60))
          : 5,
        speakerStyle: (metadata as any)?.speakerStyle || 'teacher_student',
        language: metadata?.language || 'English',
        ...((metadata as any)?.podcastStyle ? { podcastStyle: (metadata as any).podcastStyle } : {}),
      });
    } catch (err: any) {
      throw new Error(err.response?.data?.error || err.message);
    }
  };

  return { metadata, loading, error, generateAudio };
}
