import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { blinkAt, eyesLead, GESTURES, REST, settle, type OwlGesture, type OwlPose } from '../../../lib/owlMotion';
import { COMPANIONS } from '../../../lib/companion/registry';
import { fetchOwl } from '../../landing/owlFile';
import type { OwlStage } from '../../landing/owlStage';

export interface OwlHandle {
  play: (gesture: OwlGesture) => void;
  /** Turns the head: -1 far to the viewer's left, 1 far to the right, 0 to the student. */
  face: (side: number) => void;
}
/** Room around the owl, as parts of its box, so wings are never cut. */
const REACH = { left: 0.6, right: 0.6, top: 0.4, bottom: 0.06 };
const STAND = { x: 0.5, y: 0.95, scale: 1.12 };
export const OWL_ASPECT = 0.8;

/**
 * The same owl as on the landing page, standing beside the other two when it has something to say. It
 * glides in, answers with its own movements, and is drawn only while it is there. `still`: its picture.
 */
export const OwlActor = forwardRef<OwlHandle, { height: number; up: boolean; still: boolean; onTouch: () => void }>(function OwlActor({ height, up, still, onTouch }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const mind = useRef<{ gesture: OwlGesture | null; next: OwlGesture | null; t: number; side: number }>({ gesture: null, next: null, t: 0, side: 0 });
  const flat = still || failed;

  useImperativeHandle(ref, () => ({
    play(gesture) {
      const m = mind.current;
      if (m.gesture && GESTURES[m.gesture].locked) m.next = gesture;
      else Object.assign(m, { gesture, t: 0 });
    },
    face: (side) => { mind.current.side = side; },
  }), []);

  useEffect(() => {
    if (flat || !up) return;
    const el = canvas.current;
    if (!el) return;
    let gone = false;
    let stage: OwlStage | null = null;
    let raf = 0;
    let last = 0;
    let clock = 0;
    let blinkT = -1;
    let nextBlink = 1.5;
    const m = mind.current;
    // What it was asked to do while it was still on its way comes after the landing
    m.next = m.gesture ?? m.next;
    Object.assign(m, { gesture: 'arrive', t: 0 });
    const pose: OwlPose = { ...REST, ...GESTURES.arrive.at(0) };
    const speed: OwlPose = { ...REST };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      if (document.hidden) return;
      clock += dt;
      m.t += dt;
      if (m.gesture && m.t >= GESTURES[m.gesture].length && !GESTURES[m.gesture].hold) Object.assign(m, { gesture: m.next, next: null, t: 0 });
      // A held pose is let go after a while: here nobody is pointing at anything
      else if (m.gesture && GESTURES[m.gesture].hold && m.t > 3.5) m.gesture = null;
      const spec = m.gesture ? GESTURES[m.gesture] : null;
      const target: OwlPose = { ...REST, ...spec?.at(m.t) };
      if (!spec?.ownsHead) {
        target.yaw += m.side * 34;
        target.turn += m.side * 8;
      }
      target.sway += Math.sin(clock * 0.7) * 0.8;
      target.tail += Math.sin(clock * 1.3) * 2;
      if (clock > nextBlink && blinkT < 0) blinkT = 0;
      const blink = blinkAt(blinkT);
      if (blinkT >= 0 && (blinkT += dt) > 0.24) {
        blinkT = -1;
        nextBlink = clock + 2.4 + Math.random() * 3.2;
      }
      settle(pose, speed, target, dt);
      stage!.draw(pose, { blink, breath: Math.sin(clock * 1.9), gazeX: eyesLead(target.yaw - pose.yaw, 13), gazeY: eyesLead(target.pitch - pose.pitch, 9) });
      el.style.opacity = String(Math.min(1, Math.max(0, (pose.shiftX + 62) / 24)));
    };
    fetchOwl().catch(() => {}); // beside the code, not after it
    import('../../landing/owlStage')
      .then((x) => x.createOwlStage(el, { reach: REACH, stand: STAND, aspect: OWL_ASPECT }))
      .then((made) => {
        if (gone) return made.dispose();
        stage = made;
        raf = requestAnimationFrame(frame);
      })
      .catch(() => { if (!gone) setFailed(true); });
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      stage?.dispose();
    };
  }, [flat, up]);

  return (
    <div data-pair-owl={flat ? 'still' : '3d'} onClick={(e) => { e.stopPropagation(); onTouch(); }} className="pointer-events-auto relative cursor-pointer" style={{ height, width: height * OWL_ASPECT }}>
      {flat
        ? <img src={COMPANIONS.owl.standing} alt="" draggable={false} className="h-full w-full select-none object-contain object-bottom" />
        : <canvas ref={canvas} aria-hidden className="pointer-events-none absolute max-w-none opacity-0" style={{ left: `${-REACH.left * 100}%`, top: `${-REACH.top * 100}%`, width: `${(1 + REACH.left + REACH.right) * 100}%`, height: `${(1 + REACH.top + REACH.bottom) * 100}%` }} />}
    </div>
  );
});
