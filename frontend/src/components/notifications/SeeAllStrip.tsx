import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { cn } from '../../lib/utils';
import { emblemDots } from '../passport/emblemDots';
import { EMBLEM, LEATHER_URL, startFoil, type FoilScene } from './foilLeather';

/** The same emblem without the light, for the first moment and for browsers that cannot draw it. */
const StillEmblem = () => (
  <svg viewBox="0 2 28.6 22.5" aria-hidden="true" className="absolute top-1/2 -translate-y-1/2" style={{ height: EMBLEM.height, right: EMBLEM.right }}>
    {emblemDots().map((d) => <circle key={`${d.x}-${d.y}`} cx={d.x} cy={d.y} r={d.r} fill={d.isGoal ? '#d8e7a8' : '#d4ddf2'} />)}
  </svg>
);

/** The foot of the bell's panel: a strip of the Passport's leather with the Sadhya emblem in foil. */
export function SeeAllStrip({ onOpen }: { onOpen: () => void }) {
  const surface = useRef<HTMLSpanElement>(null);
  const scene = useRef<FoilScene | null>(null);
  const [lit, setLit] = useState(false);

  useEffect(() => {
    if (!surface.current) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scene.current = startFoil(surface.current, still, () => setLit(true), () => setLit(false));
    return () => { scene.current?.stop(); scene.current = null; };
  }, []);

  return (
    <Link
      to="/notifications"
      onClick={onOpen}
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        scene.current?.aim({ x: e.clientX - box.left, y: e.clientY - box.top });
      }}
      onPointerLeave={() => scene.current?.aim(null)}
      className="group/strip relative flex h-[92px] shrink-0 items-center overflow-hidden bg-[#36478c] bg-cover px-5 text-white outline-none"
      style={{ backgroundImage: `url(${LEATHER_URL})` }}
    >
      {!lit && <StillEmblem />}
      <span ref={surface} aria-hidden="true" className={cn('absolute inset-0', !lit && 'invisible')} />
      {/* The edge where the panel lies on the leather */}
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-2 bg-gradient-to-b from-[#0a0f2a]/45 to-transparent" />
      <span className="relative flex items-center gap-2 text-[14px] font-semibold [text-shadow:0_1px_1px_rgb(10_15_42/0.65)]">
        See all notifications
        <ArrowRight className="size-4 transition-transform duration-200 group-hover/strip:translate-x-1 motion-reduce:transition-none" strokeWidth={2.25} aria-hidden="true" />
      </span>
      {/* Drawn last: the link's own outline would lie under the leather */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-1 rounded-xl border-2 border-white opacity-0 group-focus-visible/strip:opacity-100" />
    </Link>
  );
}
