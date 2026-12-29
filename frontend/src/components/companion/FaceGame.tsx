import React, { Suspense, useMemo, useState } from 'react';
import { shuffle } from '../../lib/companion/activities';
import { chosenCompanion, canUseWebGL, prefersStill } from '../../lib/companion/chosen';
import type { Emotion } from '../../lib/companion/emotions';
import { cn } from '../../lib/utils';

const CompanionFace = React.lazy(() => import('./CompanionFace'));
/** Only expressions that cannot be taken for one another. */
const FACES: [Emotion, string][] = [['surprised', 'Surprised'], ['angry', 'Cross'], ['sleepy', 'Sleepy'], ['celebrating', 'Delighted'], ['sad', 'Sad'], ['confused', 'Puzzled']];
const ROUNDS = 4;

/** The companion pulls a face; the student says which one it is. */
export function FaceGame({ onDone }: { onDone: (right: number, of: number) => void }) {
  const [usable] = useState(canUseWebGL);
  const rounds = useMemo(() => shuffle(FACES, Math.random).slice(0, ROUNDS).map((face) => ({
    face, options: shuffle([face, ...shuffle(FACES.filter((f) => f !== face), Math.random).slice(0, 2)], Math.random),
  })), []);
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<Emotion | null>(null);
  const [right, setRight] = useState(0);
  if (!usable) return <p className="py-8 text-[14px]">This device cannot show the companion in 3D, so this game is not available here.</p>;
  const { face: [emotion, name], options } = rounds[at];
  return (
    <div>
      <div className="mx-auto h-[210px] w-[230px]" role="img" aria-label={picked ? name : 'The companion is making a face'}>
        <Suspense fallback={null}><CompanionFace companion={chosenCompanion()} emotion={emotion} still={prefersStill()} /></Suspense>
      </div>
      <p className="mt-2 text-center text-[15px] font-medium">Which face is this?</p>
      <div className="mt-3 flex gap-2">
        {options.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-disabled={picked !== null}
            onClick={() => {
              if (picked) return;
              setPicked(id);
              const n = right + (id === emotion ? 1 : 0);
              setRight(n);
              window.setTimeout(() => {
                if (at + 1 === rounds.length) return onDone(n, rounds.length);
                setPicked(null);
                setAt(at + 1);
              }, 1300);
            }}
            className={cn(
              'min-h-[44px] flex-1 cursor-pointer rounded-xl border px-2 text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8ba32b]',
              !picked ? 'border-slate-200 hover:border-slate-400 dark:border-white/12 dark:hover:border-white/35'
                : id === emotion ? 'border-[#6f8a1f] bg-[#8ba32b]/12 dark:border-[#c8e558] dark:bg-[#c8e558]/12'
                : id === picked ? 'border-[#c4574a] dark:border-[#ff9f92]' : 'border-slate-200 opacity-55 dark:border-white/10',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="mt-3 min-h-[20px] text-center text-[13.5px] text-slate-600 dark:text-slate-300" aria-live="polite">
        {picked && (picked === emotion ? 'Right.' : `It was ${name.toLowerCase()}.`)}
      </p>
    </div>
  );
}
