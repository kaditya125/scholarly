import React, { lazy, Suspense, useState, type RefObject } from 'react';
import type { StudentMascotHandle, TouchZoneHandler } from './types';
import type { Speaker } from '../../../lib/landingGuide/director';

const Stage = lazy(() => import('../../dashboard/StudentMascotStage'));

/** Small pictures of the two, for phones, reduced motion and data saver. */
const still = (id: Speaker) => `/images/landing/companion-${id}.webp`;

/** One of them failing to load must never take the page down with it. */
class Safely extends React.Component<{ onFail: () => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function CompanionActor({ id, mode, held, paused, isDarkMode, boxRef, handleRef, onTouch, onFail, walksIn = true }: {
  id: Speaker;
  mode: 'still' | '3d';
  /** Out of sight, waiting for its entrance. */
  held: boolean;
  paused: boolean;
  isDarkMode: boolean;
  /** Moved sideways by the guide; the walk itself comes from the skeleton. */
  boxRef: (el: HTMLDivElement | null) => void;
  handleRef: RefObject<StudentMascotHandle | null>;
  onTouch: TouchZoneHandler;
  onFail: () => void;
  /** False: already standing there when first seen. */
  walksIn?: boolean;
}) {
  const [hitArea, setHitArea] = useState<HTMLDivElement | null>(null);
  return (
    <div ref={boxRef} data-duo-actor={id} data-held={held} className="absolute bottom-0 left-0 h-full aspect-[592/697] will-change-transform">
      {mode === 'still' ? (
        <img
          src={still(id)} alt="" draggable={false} decoding="async"
          className={`w-full h-full object-contain object-bottom select-none transition-opacity duration-300 ${held ? 'opacity-0' : ''}`}
        />
      ) : (
        <Safely onFail={onFail}>
          {/* Wider than the companion, so a step or a gesture is never cut at an edge */}
          <div className="absolute inset-y-0 -inset-x-[75%]">
            <Suspense fallback={null}>
              <Stage
                companion={id}
                isDarkMode={isDarkMode}
                isCompact={false}
                controllerRef={handleRef}
                initialClip={!walksIn ? 'Idle_Breathing' : id === 'male' ? 'Walk_In' : 'Walk_In_Right'}
                held={held}
                paused={paused}
                hitArea={hitArea}
                onTouch={onTouch}
              />
            </Suspense>
          </div>
          <div ref={setHitArea} className={`absolute inset-y-0 inset-x-[28%] ${held ? '' : 'pointer-events-auto'}`} />
        </Safely>
      )}
    </div>
  );
}
