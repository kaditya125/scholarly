/** True while the server is still working on an episode. PENDING means nobody has started it. */
export function isPodcastInProgress(status?: string): boolean {
  return !!status && !['PENDING', 'READY', 'FAILED', 'CANCELLED'].includes(status);
}
