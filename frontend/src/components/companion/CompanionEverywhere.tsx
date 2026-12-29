import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../lib/AuthContext';
import { isAssessmentPath } from '../../lib/companion/brain';
import { emitCompanion } from '../../lib/companion/events';
import { studySession, TICK_MS } from '../../lib/companion/studySession';
import { OPEN_ACTIVITIES_EVENT } from '../../hooks/companion/useCompanionAction';

const ActivityPanel = React.lazy(() => import('./ActivityPanel').then((m) => ({ default: m.ActivityPanel })));

/**
 * The part of the companion without a body: it keeps the study clock and opens the breaks, on every
 * page. What is said about them comes from the pair (components/companion/pair). Never in a test.
 */
export function CompanionEverywhere() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [playing, setPlaying] = useState(false);
  const path = useRef(pathname);
  path.current = pathname;
  const uid = user && !user.isAnonymous ? user.uid : undefined;

  useEffect(() => {
    if (!uid) return;
    let lastInput = Date.now();
    const seen = () => { lastInput = Date.now(); };
    const names = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    names.forEach((n) => window.addEventListener(n, seen, { passive: true }));
    const timer = window.setInterval(() => {
      const minutes = studySession.tick(Date.now(), { path: path.current, visible: !document.hidden, lastInput, inAssessment: isAssessmentPath(path.current) });
      if (minutes) emitCompanion({ type: 'long_study_session', minutes });
    }, TICK_MS);
    return () => {
      names.forEach((n) => window.removeEventListener(n, seen));
      window.clearInterval(timer);
      studySession.reset();
    };
  }, [uid]);

  useEffect(() => {
    const open = () => setPlaying(true);
    window.addEventListener(OPEN_ACTIVITIES_EVENT, open);
    return () => window.removeEventListener(OPEN_ACTIVITIES_EVENT, open);
  }, []);
  // Leaving for a test closes everything
  useEffect(() => {
    setPlaying(false);
  }, [pathname]);

  if (!playing || !uid || isAssessmentPath(pathname)) return null;
  return <Suspense fallback={null}><ActivityPanel onClose={() => setPlaying(false)} /></Suspense>;
}
