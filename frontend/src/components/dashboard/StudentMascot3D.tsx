import React, { Suspense, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { CompanionId, EntranceClip, MascotActionName, MascotTouchHandlers, StudentMascotHandle } from './StudentMascotStage';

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

interface Actor {
  key: number;
  companion: CompanionId;
  /** Loaded but still waiting for the other one to set off. */
  held: boolean;
}

export interface StudentMascot3DProps extends MascotTouchHandlers {
  isDarkMode: boolean;
  fallbackSrc: string;
  fallbackAlt: string;
  className?: string;
  /** Controlled companion ('male' | 'female'). Falls back to persisted user preference. */
  companion?: CompanionId;
  onCompanionChange?: (companion: CompanionId) => void;
  /** Standing in the corner of the screen, which it enters from the right. */
  inCorner?: boolean;
  /** Walking across the page: the glow of its usual place stays behind. */
  isCrossing?: boolean;
  /** Stops drawing, for when it is scrolled out of view. */
  paused?: boolean;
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
      inCorner = false,
      isCrossing = false,
      paused = false,
      onReady,
      onTouch,
      onSpin,
      onActionChange,
      forceInitialClip,
    },
    ref
  ) => {
    const hoverCooldownRef = useRef(0);
    const [canUse3D, setCanUse3D] = useState(false);
    const [isCompact, setIsCompact] = useState(false);
    const [ready, setReady] = useState(false);
    const [hitArea, setHitArea] = useState<HTMLDivElement | null>(null);

    /** Usually one companion; two while they change places. The last one is the current one. */
    const [actors, setActors] = useState<Actor[]>(() => [{ key: 0, companion: controlledCompanion ?? readStoredCompanion(), held: false }]);
    const handlesRef = useRef(new Map<number, React.MutableRefObject<StudentMascotHandle | null>>());
    const handleOf = (key: number) => {
      let handle = handlesRef.current.get(key);
      if (!handle) handlesRef.current.set(key, (handle = { current: null }));
      return handle;
    };
    const current = actors[actors.length - 1];
    const innerRef = { get current() { return handleOf(current.key).current; } };
    /** What the student picked last; it may change again while a switch is still playing. */
    const [wanted, setWanted] = useState<CompanionId>(current.companion);
    const wantedRef = useRef(wanted);
    const switchRef = useRef<{ key: number; gone: boolean; arrived: boolean; timer: number } | null>(null);
    useEffect(() => () => {
      if (switchRef.current) window.clearTimeout(switchRef.current.timer);
    }, []);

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

    const endSwitch = (companion: CompanionId, key: number) => {
      const running = switchRef.current;
      if (!running || running.key !== key) return;
      window.clearTimeout(running.timer);
      switchRef.current = null;
      if (wantedRef.current !== companion) startSwitch(companion, key, wantedRef.current);
    };

    /** One waves and walks off to the right; at its first step the other walks in from the left. */
    const startSwitch = (from: CompanionId, fromKey: number, to: CompanionId) => {
      const key = fromKey + 1;
      const release = () => setActors((list) => list.map((a) => (a.key === key ? { ...a, held: false } : a)));
      const remove = () => {
        setActors((list) => list.filter((a) => a.key === key));
        handlesRef.current.delete(fromKey);
      };
      switchRef.current = {
        key,
        gone: false,
        arrived: false,
        // Covers a render loop that stalls (tab hidden, lost WebGL context)
        timer: window.setTimeout(() => {
          release();
          remove();
          endSwitch(to, key);
        }, 25000),
      };
      setActors([{ key: fromKey, companion: from, held: false }, { key, companion: to, held: true }]);
      onCompanionChange?.(to);
      handleOf(fromKey).current?.playWalkAway(() => {
        remove();
        const running = switchRef.current;
        if (running?.key !== key) return;
        running.gone = true;
        if (running.arrived) endSwitch(to, key);
      }, release);
    };

    /** The newcomer has stopped walking and starts to wave. */
    const handleArrived = (actor: Actor) => {
      const running = switchRef.current;
      if (running?.key !== actor.key) return;
      running.arrived = true;
      if (running.gone) endSwitch(actor.companion, actor.key);
    };

    const handleSwitch = (next: CompanionId) => {
      if (next === wantedRef.current) return;
      wantedRef.current = next;
      setWanted(next);
      try {
        localStorage.setItem(COMPANION_KEY, next);
      } catch {
        // ignore storage quota/privacy restrictions
      }
      if (switchRef.current) return; // picked up when the running switch ends
      if (!ready || !innerRef.current) {
        setActors([{ key: current.key + 1, companion: next, held: false }]);
        onCompanionChange?.(next);
        return;
      }
      startSwitch(current.companion, current.key, next);
    };

    // Follow a parent that controls the choice
    useEffect(() => {
      if (controlledCompanion) handleSwitch(controlledCompanion);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [controlledCompanion]);

    /** Turns up in a new place. A change of companion still under way is over by then. */
    const enter = (clip: EntranceClip) => {
      const running = switchRef.current;
      if (running) {
        window.clearTimeout(running.timer);
        switchRef.current = null;
        handlesRef.current.delete(running.key - 1);
        setActors((list) => list.filter((a) => a.key === running.key).map((a) => ({ ...a, held: false })));
        if (wantedRef.current !== current.companion) {
          setActors([{ key: running.key + 1, companion: wantedRef.current, held: false }]);
          onCompanionChange?.(wantedRef.current);
          return;
        }
      }
      innerRef.current?.enter(clip);
    };

    /** The other model starts loading as soon as the pointer nears the switch. */
    const preloadOther = () => {
      import('./StudentMascotStage')
        .then((m) => m.preloadCompanion(wantedRef.current === 'male' ? 'female' : 'male'))
        .catch(() => {});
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
      playWalkAway: (onGone, onLeaving, opts) => {
        // Not loaded, or the still picture: nobody has to walk
        if (!innerRef.current) {
          onLeaving?.();
          onGone?.();
        } else innerRef.current.playWalkAway(onGone, onLeaving, opts);
      },
      // While two of them change places there is nobody to send across
      cross: (way, opts) => (!switchRef.current && innerRef.current?.cross(way, opts)) || false,
      enter,
      walkFrom: (px, opts) => (!switchRef.current && innerRef.current?.walkFrom(px, opts)) || false,
      lookAt: (point, opts) => innerRef.current?.lookAt(point, opts),
      playHoverAck: () => innerRef.current?.playHoverAck(),
      express: (emotion) => innerRef.current?.express(emotion),
      playReaction: (clips, opts) => innerRef.current?.playReaction(clips, opts),
    }));

    // Subtle friendly hover acknowledgment (with cooldown so it never spams)
    const handleHover = () => {
      const now = Date.now();
      if (now - hoverCooldownRef.current < 4500) return;
      hoverCooldownRef.current = now;
      innerRef.current?.playHoverAck();
    };

    const initialClipOf = (actor: Actor) => 
      inCorner ? 'Walk_In_Right' : actor.key === 0 ? initialClipRef.current : forceInitialClip ?? 'Walk_In';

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
        data-companion={current.companion}
      >
        {/* Subtle ambient backing glow matching theme */}
        <div
          aria-hidden="true"
          className="absolute inset-2 rounded-full pointer-events-none -z-10 transition-opacity duration-300"
          style={{
            opacity: isCrossing ? 0 : 1,
            background: isDarkMode
              ? 'radial-gradient(circle, rgba(120,136,190,0.16), transparent 72%)'
              : 'radial-gradient(circle, rgba(215,232,250,0.42), transparent 72%)',
          }}
        />

        {/* Static fallback remains visible seamlessly until WebGL model paints its first frame */}
        <div
          className={`absolute inset-0 flex items-center justify-center transition-opacity duration-300 ${
            ready ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
          aria-hidden={ready}
        >
          {fallbackNode}
        </div>

        {canUse3D && (
          <MascotErrorBoundary fallback={fallbackNode}>
            {/* Wider than the companion, so walking off and falling are never cut at an edge; clicks pass through */}
            {actors.map((actor) => (
              <div key={actor.key} aria-hidden="true" className="absolute inset-y-0 -inset-x-[45%] pointer-events-none">
                {/* Its own boundary: loading one must not hide the other */}
                <Suspense fallback={null}>
                  <LazyMascotStage
                    companion={actor.companion}
                    isDarkMode={isDarkMode}
                    isCompact={isCompact}
                    controllerRef={handleOf(actor.key)}
                    initialClip={initialClipOf(actor)}
                    held={actor.held}
                    hitArea={hitArea}
                    paused={paused}
                    onReady={() => {
                      setReady(true);
                      if (!switchRef.current) onReady?.();
                    }}
                    onActionChange={(clip) => {
                      if (clip === 'Wave_Greeting') handleArrived(actor);
                      onActionChange?.(clip);
                    }}
                    onTouch={onTouch}
                    onSpin={onSpin}
                  />
                </Suspense>
              </div>
            ))}
            <div ref={setHitArea} data-companion-hit className="absolute inset-0" />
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
            onPointerEnter={preloadOther}
          >
            {(['male', 'female'] as const).map((id) => {
              const active = wanted === id;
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
