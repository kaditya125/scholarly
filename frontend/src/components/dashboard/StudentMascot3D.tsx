import React, { Suspense, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { CompanionId, MascotActionName, MascotTouchHandlers, StudentMascotHandle } from './StudentMascotStage';

const LazyMascotStage = React.lazy(() => import('./StudentMascotStage'));

const GREETED_KEY = 'sadhya_mascot_greeted_v1';
const COMPANION_KEY = 'sadhya_companion_v1';

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl')
    );
  } catch {
    return false;
  }
}

function readStoredCompanion(): CompanionId {
  try {
    const val = localStorage.getItem(COMPANION_KEY);
    return val === 'female' ? 'female' : 'male';
  } catch {
    return 'male';
  }
}

class MascotErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

export interface StudentMascot3DProps extends MascotTouchHandlers {
  isDarkMode: boolean;
  fallbackSrc: string;
  fallbackAlt: string;
  className?: string;
  /** Controlled companion ('male' | 'female'). Falls back to persisted user preference. */
  companion?: CompanionId;
  onCompanionChange?: (companion: CompanionId) => void;
  /** Show compact Male/Female companion toggle pill beneath the mascot. */
  showSwitcher?: boolean;
  /** Called once the 3D companion is on screen and can react (never in the static fallback). */
  onReady?: () => void;
  /** Optional debug/QA callback invoked whenever clip changes. */
  onActionChange?: (clip: MascotActionName) => void;
  /** Force a specific initial clip (used for automated QA/recording). */
  forceInitialClip?: 'Walk_In' | 'Wave_Greeting' | 'Idle_Breathing';
}

export const StudentMascot3D = React.forwardRef<StudentMascotHandle, StudentMascot3DProps>(
  (
    {
      isDarkMode,
      fallbackSrc,
      fallbackAlt,
      className = '',
      companion: controlledCompanion,
      onCompanionChange,
      showSwitcher = true,
      onReady,
      onTouch,
      onSpin,
      onActionChange,
      forceInitialClip,
    },
    ref
  ) => {
    const innerRef = useRef<StudentMascotHandle | null>(null);
    const hoverCooldownRef = useRef(0);
    const [canUse3D, setCanUse3D] = useState(false);
    const [isCompact, setIsCompact] = useState(false);
    const [ready, setReady] = useState(false);
    const [internalCompanion, setInternalCompanion] = useState<CompanionId>(() => readStoredCompanion());
    const hasSwitchedRef = useRef(false);
    /** The companion walking in next while the current one walks out. */
    const [incoming, setIncoming] = useState<CompanionId | null>(null);
    const incomingRef = useRef<CompanionId | null>(null);
    const leaveTimerRef = useRef<number | null>(null);
    useEffect(() => () => {
      if (leaveTimerRef.current != null) window.clearTimeout(leaveTimerRef.current);
    }, []);

    const activeCompanion = controlledCompanion ?? internalCompanion;

    useEffect(() => {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      const compact = window.innerWidth < 640;
      setIsCompact(compact);
      if (!reduced && detectWebGL()) {
        setCanUse3D(true);
      }
      const onResize = () => setIsCompact(window.innerWidth < 640);
      window.addEventListener('resize', onResize, { passive: true });
      return () => window.removeEventListener('resize', onResize);
    }, []);

    // Determine initial entrance clip once per browser session (no replay on React rerenders!)
    const initialClipRef = useRef<'Walk_In' | 'Wave_Greeting' | 'Idle_Breathing'>(
      forceInitialClip ??
        (() => {
          try {
            return sessionStorage.getItem(GREETED_KEY) === '1' ? 'Wave_Greeting' : 'Walk_In';
          } catch {
            return 'Walk_In';
          }
        })()
    );

    /** The current companion is gone: show whichever one the student picked last. */
    const finishSwitch = () => {
      if (leaveTimerRef.current != null) window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
      const next = incomingRef.current;
      if (!next) return;
      incomingRef.current = null;
      if (next === activeCompanion) {
        // Changed their mind while it was leaving: the same companion walks back in
        setIncoming(null);
        innerRef.current?.playGreeting();
        return;
      }
      setReady(false);
      if (controlledCompanion === undefined) setInternalCompanion(next);
      onCompanionChange?.(next);
    };

    const handleSwitch = (next: CompanionId) => {
      if (next === (incoming ?? activeCompanion)) return;
      hasSwitchedRef.current = true;
      setIncoming(next);
      const alreadyLeaving = incomingRef.current !== null;
      incomingRef.current = next;
      try {
        localStorage.setItem(COMPANION_KEY, next);
      } catch {
        // ignore storage quota/privacy restrictions
      }
      if (alreadyLeaving) return;
      if (!ready || !innerRef.current) {
        finishSwitch();
        return;
      }
      import('./StudentMascotStage').then((m) => m.preloadCompanion(next)).catch(() => {});
      // The timer covers a render loop that stalls (tab hidden, lost WebGL context)
      leaveTimerRef.current = window.setTimeout(finishSwitch, 10000);
      innerRef.current.playWalkAway(finishSwitch);
    };

    useImperativeHandle(ref, () => ({
      playGreeting: () => innerRef.current?.playGreeting(),
      playIdle: () => innerRef.current?.playIdle(),
      playWave: () => innerRef.current?.playWave(),
      playSmile: () => innerRef.current?.playSmile(),
      playBlink: () => innerRef.current?.playBlink(),
      playLookAround: () => innerRef.current?.playLookAround(),
      playPoint: (dir) => innerRef.current?.playPoint(dir),
      playThinking: () => innerRef.current?.playThinking(),
      playCelebrate: () => innerRef.current?.playCelebrate(),
      playWalkAway: (onGone) => innerRef.current?.playWalkAway(onGone),
      playHoverAck: () => innerRef.current?.playHoverAck(),
      playReaction: (clips, opts) => innerRef.current?.playReaction(clips, opts),
    }));

    // Subtle friendly hover acknowledgment (with cooldown so it never spams)
    const handleHover = () => {
      const now = Date.now();
      if (now - hoverCooldownRef.current < 4500) return;
      hoverCooldownRef.current = now;
      innerRef.current?.playHoverAck();
    };

    const effectiveInitialClip = hasSwitchedRef.current
      ? (forceInitialClip ?? 'Walk_In')
      : initialClipRef.current;

    const fallbackNode = (
      <img
        src={fallbackSrc}
        alt={fallbackAlt}
        className="w-full h-full object-contain pointer-events-none select-none"
        loading="eager"
        decoding="async"
        draggable={false}
      />
    );

    return (
      <div
        className={`relative shrink-0 select-none ${className}`}
        onMouseEnter={handleHover}
        aria-label={fallbackAlt}
        data-mascot-ready={ready ? 'true' : 'false'}
        data-mascot-mode={canUse3D ? '3d' : 'static'}
        data-companion={activeCompanion}
      >
        {/* Subtle ambient backing glow matching theme */}
        <div
          aria-hidden="true"
          className="absolute inset-2 rounded-full pointer-events-none -z-10"
          style={{
            background: isDarkMode
              ? 'radial-gradient(circle, rgba(120,136,190,0.16), transparent 72%)'
              : 'radial-gradient(circle, rgba(215,232,250,0.42), transparent 72%)',
          }}
        />

        {/* Static fallback remains visible seamlessly until WebGL model paints its first frame */}
        <div
          className={`absolute inset-0 flex items-center justify-center transition-opacity duration-300 ${
            ready || incoming ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
          aria-hidden={ready || !!incoming}
        >
          {fallbackNode}
        </div>

        {canUse3D && (
          <MascotErrorBoundary fallback={fallbackNode}>
            <Suspense fallback={null}>
              <div
                className={`w-full h-full transition-opacity duration-300 ${ready ? 'opacity-100' : 'opacity-0'}`}
              >
                <LazyMascotStage
                  companion={activeCompanion}
                  isDarkMode={isDarkMode}
                  isCompact={isCompact}
                  controllerRef={innerRef}
                  initialClip={effectiveInitialClip}
                  onReady={() => {
                    setReady(true);
                    setIncoming(null);
                    onReady?.();
                  }}
                  onActionChange={onActionChange}
                  onTouch={onTouch}
                  onSpin={onSpin}
                />
              </div>
            </Suspense>
          </MascotErrorBoundary>
        )}

        {/* Compact low-profile Male/Female companion toggle pill beneath feet */}
        {canUse3D && showSwitcher && (
          <div
            role="group"
            aria-label="Choose study companion"
            className={`absolute -bottom-3.5 left-1/2 -translate-x-1/2 z-20 inline-flex items-center p-[2px] rounded-full border backdrop-blur-md transition-opacity duration-200 ${
              isDarkMode
                ? 'bg-[#1a1a1f]/80 border-white/10 text-slate-300'
                : 'bg-white/85 border-slate-200/90 text-slate-600 shadow-2xs'
            }`}
            onMouseEnter={(e) => e.stopPropagation()}
          >
            {(['male', 'female'] as const).map((id) => {
              const active = (incoming ?? activeCompanion) === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-companion-toggle={id}
                  aria-pressed={active}
                  onClick={() => handleSwitch(id)}
                  className={`px-2 py-[1px] rounded-full text-[9.5px] font-medium leading-tight tracking-tight transition-colors cursor-pointer ${
                    active
                      ? isDarkMode
                        ? 'bg-[#c8e558]/20 text-[#c8e558]'
                        : 'bg-[#0f172a] text-white'
                      : isDarkMode
                      ? 'text-slate-400 hover:text-white'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {id === 'male' ? 'Boy' : 'Girl'}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }
);

StudentMascot3D.displayName = 'StudentMascot3D';
export type { CompanionId, MascotActionName, StudentMascotHandle };
