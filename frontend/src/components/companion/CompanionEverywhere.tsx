import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { useAuth } from '../../lib/AuthContext';
import { useTheme } from '../../lib/ThemeContext';
import { companionBrain, isAssessmentPath } from '../../lib/companion/brain';
import { chosenCompanion } from '../../lib/companion/chosen';
import { onCompanionEvent, emitCompanion, Rank } from '../../lib/companion/events';
import { isStudyPath, studySession, TICK_MS } from '../../lib/companion/studySession';
import { OPEN_ACTIVITIES_EVENT } from '../../hooks/companion/useCompanionAction';
import { cn } from '../../lib/utils';

const ActivityPanel = React.lazy(() => import('./ActivityPanel').then((m) => ({ default: m.ActivityPanel })));

interface Note { id: number; text: string; kind: 'break' | 'chapter' }
const SHOW_MS = 14000;
let noteId = 0;

/**
 * The part of the companion that is there on every page: it keeps the study clock, opens the breaks,
 * and on pages without a companion shows a small note when one is really worth it. Never in a test.
 */
export function CompanionEverywhere() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const isDark = useTheme().theme === 'dark';
  const [note, setNote] = useState<Note | null>(null);
  const [playing, setPlaying] = useState(false);
  const path = useRef(pathname);
  path.current = pathname;
  const uid = user && !user.isAnonymous ? user.uid : undefined;
  const allowed = !!uid && isStudyPath(pathname) && !isAssessmentPath(pathname);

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
    if (!uid) return;
    return onCompanionEvent((e) => {
      if (e.type !== 'long_study_session' && e.type !== 'chapter_completed') return false;
      const r = companionBrain.react(e, { now: Date.now(), inAssessment: isAssessmentPath(path.current) });
      if (!r?.text) return false;
      setNote({ id: ++noteId, text: r.text, kind: e.type === 'chapter_completed' ? 'chapter' : 'break' });
      return true;
    }, Rank.Note);
  }, [uid]);

  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => setNote(null), SHOW_MS);
    return () => window.clearTimeout(t);
  }, [note]);

  useEffect(() => {
    const open = () => setPlaying(true);
    window.addEventListener(OPEN_ACTIVITIES_EVENT, open);
    return () => window.removeEventListener(OPEN_ACTIVITIES_EVENT, open);
  }, []);
  // Leaving for a test closes everything
  useEffect(() => {
    setNote(null);
    setPlaying(false);
  }, [pathname]);

  return (
    <>
      {note && allowed && (
        <div
          role="status"
          data-companion-note={note.kind}
          className={cn(
            'fixed bottom-4 left-4 right-4 z-[60] flex items-start gap-3 rounded-2xl border p-3.5 pr-10 shadow-lg sm:left-auto sm:right-5 sm:bottom-5 sm:w-[340px]',
            isDark ? 'border-white/12 bg-[#1c1c1f] text-slate-100' : 'border-slate-200 bg-white text-slate-800',
          )}
        >
          <img src={`/images/companion-${chosenCompanion()}.webp`} alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-full bg-[#e6ecd2] object-cover dark:bg-[#2a2f1c]" />
          <div className="min-w-0">
            <p className="font-hand text-[17px] leading-[1.25]">{note.text}</p>
            <button
              type="button"
              onClick={() => {
                setNote(null);
                if (note.kind === 'break') setPlaying(true);
                else navigate('/tests');
              }}
              className="mt-2 h-8 cursor-pointer rounded-full bg-slate-900 px-3.5 text-[12.5px] font-semibold text-white hover:bg-slate-700 dark:bg-[#c8e558] dark:text-slate-900 dark:hover:bg-[#d5ee70]"
            >
              {note.kind === 'break' ? 'Take a break' : 'Practise'}
            </button>
          </div>
          <button type="button" onClick={() => setNote(null)} aria-label="Dismiss" className="absolute right-2 top-2 cursor-pointer rounded-lg p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {playing && uid && !isAssessmentPath(pathname) && (
        <Suspense fallback={null}><ActivityPanel onClose={() => setPlaying(false)} /></Suspense>
      )}
    </>
  );
}
