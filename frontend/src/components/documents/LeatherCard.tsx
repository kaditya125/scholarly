import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight, Atom, BookOpen, Calculator, Dna, FlaskConical, Globe2, Hexagon, KeyRound, Landmark,
  Languages, Leaf, type LucideIcon, NotebookPen, Scale, ScrollText, TrendingUp, Trophy,
} from 'lucide-react';
import type { BookSpec } from '../../lib/library3d/bookSpec';
import { cn } from '../../lib/utils';
import type { EmblemName } from '../../lib/library3d/dotEmblems';
import matUrl from '../../assets/books/mat.webp';
import { faceOf, formOf, seedOf, shadowOf, useCover } from './coverPress';
import { useLeaves, useMaterials } from './leatherMaterials';
import '../passport/passport-promo.css';

const EASE = [0.16, 1, 0.3, 1] as const;

/** One shelf of cards, the width of the Student Passport card on the dashboard. */
export const CARD_GRID = 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5';

const ICONS: Record<EmblemName, LucideIcon> = {
  orbits: Atom, lattice: Hexagon, helix: Dna, circles: Calculator, flask: FlaskConical, globe: Globe2,
  columns: Landmark, scales: Scale, curve: TrendingUp, leaf: Leaf, rays: BookOpen, 'letter-a': Languages,
  'letter-hi': Languages, notes: NotebookPen, exam: Trophy, paper: ScrollText, key: KeyRound,
};
const TAGS = ['#e04856', '#3c54c8', '#e0972f', '#2f8f83', '#7a4fc0'];
const SKIES = ['from-[#6da8cb] to-[#ecd1a0]', 'from-[#e89a6b] to-[#f4dfae]', 'from-[#7cb79a] to-[#e9e3b4]', 'from-[#8f8fd0] to-[#f0c9c0]'];

function emblemOf(spec: BookSpec): EmblemName {
  if (spec.kind === 'journal') return 'notes';
  if (spec.kind === 'archive') return 'exam';
  if (spec.kind === 'booklet') return /answer|solution/i.test(spec.overline ?? '') ? 'key' : 'paper';
  return spec.motif === 'none' ? 'rays' : spec.motif;
}

/** In shares of the cover's width, so the print keeps its size on the book however wide the card is. */
const titleSize = (t: string) => {
  const longest = Math.max(...t.split(/\s+/).map((w) => w.length));
  const size = t.length <= 9 ? 11 : t.length <= 20 ? 8.6 : t.length <= 36 ? 6.6 : 5.6;
  return `${Math.min(size, 66 / longest)}cqw`; // the longest word must fit on one line
};
const SMALL_PRINT = { fontSize: '3.1cqw' };

const Shadow = ({ image, className }: { image?: string; className?: string }) => (
  <div className={cn('absolute inset-[-20%] bg-[length:100%_100%]', className)} style={{ backgroundImage: image }} />
);

/** A textbook as a leather-bound volume on the cutting mat: the Student Passport's own materials. */
function PassportScene({ spec }: { spec: BookSpec }) {
  const seed = seedOf(spec);
  const emblem = emblemOf(spec);
  const Icon = ICONS[emblem];
  const leather = spec.color;
  const materials = useMaterials(leather, emblem);
  const tag = TAGS[seed % TAGS.length];
  return (
    <div
      className="relative aspect-[16/10] w-full select-none overflow-hidden rounded-xl"
      style={{ backgroundColor: '#5c8b62', backgroundImage: materials.mat, backgroundSize: 'cover' }}
      aria-hidden="true"
    >
      <div
        className="absolute inset-x-2 top-1.5 h-[5px] border-b border-white/60 opacity-80"
        style={{ backgroundImage: 'repeating-linear-gradient(90deg, rgba(248,255,246,0.75) 0 1px, transparent 1px 6px)' }}
      />

      <div className="absolute inset-0 flex items-center justify-center pt-2">
        <div className="relative h-[110%] w-[56%] [container-type:inline-size] transition-transform duration-500 ease-out group-hover:-translate-y-1 group-hover:-rotate-[1.5deg] group-hover:scale-[1.04]">
          {/* Three stickers peek out and fan open on hover */}
          <div className={cn('absolute -top-3.5 h-[28px] w-[48px] -rotate-[4deg] rounded-t-[4px] border-[1.5px] border-[#fcfbf7] bg-gradient-to-b transition-transform duration-500 ease-out group-hover:-translate-y-1.5 group-hover:-rotate-[7deg]', SKIES[(seed >>> 3) % SKIES.length], seed & 1 ? 'left-[12%]' : 'left-[46%]')} />
          <div
            className="absolute -right-[15px] flex h-[34px] w-[26px] rotate-[4deg] items-center justify-center rounded-r-[5px] border-[1.5px] border-[#fcfbf7] bg-[#f8f5ec] pl-1.5 transition-transform duration-500 ease-out group-hover:translate-x-1.5 group-hover:rotate-[9deg]"
            style={{ top: `${26 + ((seed >>> 5) % 3) * 6}%`, color: tag }}
          >
            <Icon className="h-[13px] w-[13px]" strokeWidth={2.4} />
          </div>
          <div
            className="absolute -right-[11px] bottom-[10%] flex h-[28px] w-[20px] rotate-[7deg] flex-col items-center justify-center rounded-r-[4px] border-[1.5px] border-[#fcfbf7] transition-transform duration-500 ease-out group-hover:translate-x-2 group-hover:rotate-[13deg]"
            style={{ backgroundColor: tag }}
          >
            <span className="h-[11px] w-[14px] rounded-[1px] bg-[#fcfaf4]" />
          </div>

          <Shadow image={materials.shadow} className="translate-x-1 translate-y-2 opacity-70" />
          {/* The passport's pebbled leather, dyed in the subject's colour */}
          <div
            className="relative flex h-full w-full flex-col overflow-hidden rounded-l-[2px] rounded-r-[7px] px-2 pb-2 pt-2.5 text-white"
            style={{
              backgroundColor: leather,
              backgroundImage: materials.leather,
              backgroundSize: 'cover',
            }}
          >
            <div
              className="absolute inset-y-0 left-[9%] w-[4px]"
              style={{ background: 'linear-gradient(90deg, transparent, rgba(8,10,20,0.72) 50%, rgba(255,255,255,0.24) 70%, transparent)' }}
            />
            <div className="flex items-start justify-between gap-1 pl-1.5">
              <span className="w-[13%] shrink-0 font-bold tracking-[0.1em] text-white/80" style={SMALL_PRINT}>SADHYA</span>
              <span className="line-clamp-3 min-w-0 text-center font-black uppercase leading-[1.02] tracking-tight text-[#f7f9ff]" style={{ fontSize: titleSize(spec.title) }}>{spec.title}</span>
              <span className="flex w-[13%] shrink-0 justify-end whitespace-nowrap font-bold uppercase text-white/80" style={SMALL_PRINT}>{spec.overline}</span>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center pb-[8%] pl-1.5 pt-1">
              <div className="h-full w-[66%] bg-contain bg-center bg-no-repeat" style={{ backgroundImage: materials.emblem }} />
            </div>
            {/* Last on purpose: anything above a moving layer becomes a layer too, and a shelf has many covers */}
            <div className="sp-promo-foil-sweep absolute -inset-y-8 left-0 w-[58%]" />
          </div>
        </div>
      </div>

      {/* Leaves swaying in the window light */}
      <div className="pointer-events-none absolute inset-0 opacity-[0.36]">
        <div className="sp-promo-sway-a absolute inset-0 bg-cover bg-center" style={{ backgroundImage: materials.left }} />
        <div className="sp-promo-sway-b absolute inset-0 bg-cover bg-center" style={{ backgroundImage: materials.right }} />
      </div>
    </div>
  );
}

/**
 * The document as one of Sadhya's 3D books (journal, notebook or portfolio) on the cutting mat, with the Student Passport card's
 * motion: the book lifts, a sticker slides out, the foil catches the light and leaves sway.
 */
function BookScene({ spec }: { spec: BookSpec }) {
  const seed = seedOf(spec);
  const Icon = ICONS[emblemOf(spec)];
  const cover = useCover(spec);
  const leaves = useLeaves();
  const form = formOf(spec);
  const right = form !== 'portfolio';
  const tag = TAGS[seed % TAGS.length];
  return (
    <div className="relative aspect-[16/10] w-full select-none overflow-hidden rounded-xl bg-cover" style={{ backgroundImage: `url("${matUrl}")` }} aria-hidden="true">
      {cover && (
        <motion.div className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
          <div className="absolute inset-0 bg-cover opacity-60 transition-[transform,opacity] duration-500 ease-out group-hover:translate-x-[1.5%] group-hover:translate-y-[3%] group-hover:opacity-45" style={{ backgroundImage: `url("${shadowOf(form)}")` }} />
          {/* A sticker tucked under the cover, lying on the mat */}
          <div className={cn('absolute top-[27%] w-[15%]', right ? 'right-[14%]' : 'left-[12%]')} style={{ transform: right ? 'matrix(0.96,-0.26,0.5,0.8,0,0)' : 'matrix(0.96,0.24,-0.5,0.8,0,0)' }}>
            <div className={cn('flex aspect-[5/4] items-center rounded-[4px] border-[1.5px] border-[#fcfbf7] bg-[#f8f5ec] transition-transform duration-500 ease-out', right ? 'justify-end pr-[12%] group-hover:translate-x-[24%]' : 'justify-start pl-[12%] group-hover:-translate-x-[24%]')} style={{ color: tag }}>
              <Icon className="w-[42%]" strokeWidth={2.4} />
            </div>
          </div>
          <div className="absolute inset-0 transition-transform duration-500 ease-out group-hover:-translate-y-[3.5%] group-hover:-rotate-[1.5deg] group-hover:scale-[1.05]">
            <img src={cover} alt="" draggable={false} className="absolute inset-0 h-full w-full" />
            <div className="absolute inset-0" style={{ clipPath: faceOf(form) }}>
              <div className="sp-promo-foil-sweep absolute -inset-y-8 left-0 w-[58%]" />
            </div>
          </div>
        </motion.div>
      )}

      {/* Leaves swaying in the window light */}
      <div className="pointer-events-none absolute inset-0 opacity-[0.36]">
        <div className="sp-promo-sway-a absolute inset-0 bg-cover bg-center" style={{ backgroundImage: leaves.left }} />
        <div className="sp-promo-sway-b absolute inset-0 bg-cover bg-center" style={{ backgroundImage: leaves.right }} />
      </div>
    </div>
  );
}

export interface LeatherCardProps {
  spec: BookSpec;
  title: string;
  subtitle?: string;
  facts?: (string | number | undefined | null)[];
  status?: { label: string; tone: 'ready' | 'pending' };
  onClick: () => void;
  index?: number;
  /** What choosing it does: a collection is explored, a document is opened. */
  action?: string;
}

/** A document card in the exact style of the dashboard's Student Passport card. */
export function LeatherCard({ spec, title, subtitle, facts = [], status, onClick, index = 0, action = 'Open' }: LeatherCardProps) {
  const scene = useMemo(() => (spec.kind === 'textbook' ? <PassportScene spec={spec} /> : <BookScene spec={spec} />), [spec.key]);
  // An exam can hold hundreds of papers; only the covers about to be seen are laid out and animated
  const bay = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (!bay.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: '140px' });
    io.observe(bay.current);
    return () => io.disconnect();
  }, []);
  const line = [subtitle, ...facts].filter((f) => f !== undefined && f !== null && f !== '').join(' · ');
  return (
    <motion.button
      type="button"
      onClick={onClick}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3, delay: Math.min(index, 12) * 0.02, ease: EASE }}
      className={cn(
        'group flex h-full w-full cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border p-2.5 text-left shadow-2xs transition-[border-color,box-shadow,background-color] duration-300 hover:shadow-xs',
        'border-slate-200/90 bg-white hover:border-slate-300',
        'dark:border-white/[0.08] dark:bg-[#161619] dark:hover:border-[#c8e558]/40 dark:hover:bg-[#1b1c20]',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8ba32b]/50 dark:focus-visible:ring-[#c8e558]/50',
      )}
    >
      <span className="flex w-full flex-col">
        <span ref={bay} className="block aspect-[16/10] w-full overflow-hidden rounded-xl bg-[#5c8b62]">{near && scene}</span>
        <span className="block px-1.5 pt-3">
          <span className="line-clamp-2 text-[13.5px] font-semibold leading-snug tracking-tight text-slate-900 dark:text-white">{title}</span>
          {line && <span className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-slate-500 dark:text-slate-400">{line}</span>}
          {status && (
            <span className={cn('mt-1 flex items-center gap-1.5 text-[11px] font-medium', status.tone === 'ready' ? 'text-[#5f7a18] dark:text-[#c8e558]' : 'text-amber-700 dark:text-amber-400')}>
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {status.label}
            </span>
          )}
        </span>
      </span>
      <span className="mt-3 flex w-full items-center justify-between px-1.5 pb-1 text-[12px] font-medium text-slate-600 transition-colors group-hover:text-slate-900 dark:text-slate-400 dark:group-hover:text-[#c8e558]">
        {action}
        <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
      </span>
    </motion.button>
  );
}
