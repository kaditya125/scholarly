/**
 * What index.html put on screen before the app started, kept so the app can go on showing it while the first
 * page's own code arrives. Without this the visitor would see hero, loader, hero.
 */
let held: string | null = null;

/** Call before React takes over #root. Nothing is held once the boot screen has given way to the text page. */
export function holdBootScreen(): void {
  if (!document.documentElement.classList.contains('booting')) return;
  held = document.querySelector('.boot-splash')?.innerHTML || null;
}

export const heldBootScreen = (): string | null => held;

export function releaseBootScreen(): void {
  held = null;
}
