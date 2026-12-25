import { useEffect, useState } from 'react';
import { PassportViewMode } from '../types/studentPassport.types';

const MOBILE_BREAKPOINT = 900;

export function detectWebGLSupport(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Chooses the default viewing mode safely:
 *   - Narrow/mobile viewports (< 900px) -> Lightweight Edition (mirrors reference mobile layout)
 *   - prefers-reduced-motion -> Lightweight Edition
 *   - Missing WebGL -> Lightweight Edition
 *   - Desktop with WebGL -> Immersive 3D Mode
 */
export function usePassportMode(forcedInitial?: PassportViewMode) {
  const [webglSupported] = useState<boolean>(() => detectWebGLSupport());
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < MOBILE_BREAKPOINT : false,
  );
  const [mode, setModeState] = useState<PassportViewMode>(() => {
    if (forcedInitial === 'lightweight') return 'lightweight';
    if (forcedInitial === '3d') return detectWebGLSupport() ? '3d' : 'lightweight';
    if (typeof window === 'undefined') return 'lightweight';
    if (window.innerWidth < MOBILE_BREAKPOINT) return 'lightweight';
    if (prefersReducedMotion()) return 'lightweight';
    return detectWebGLSupport() ? '3d' : 'lightweight';
  });
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  useEffect(() => {
    const onResize = () => {
      const mobile = window.innerWidth < MOBILE_BREAKPOINT;
      setIsMobile(mobile);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const setMode = (next: PassportViewMode) => {
    if (next === '3d' && !webglSupported) {
      setFallbackNotice('WebGL is unavailable in this browser — showing Lightweight Edition.');
      setModeState('lightweight');
      return;
    }
    setFallbackNotice(null);
    setModeState(next);
  };

  const triggerWebGLFallback = (reason?: string) => {
    setFallbackNotice(reason || '3D rendering encountered an issue — switched to Lightweight Edition.');
    setModeState('lightweight');
  };

  return {
    mode,
    setMode,
    isMobile,
    webglSupported,
    fallbackNotice,
    triggerWebGLFallback,
  };
}
