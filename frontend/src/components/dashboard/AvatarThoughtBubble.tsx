import React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Bell, Gift } from "lucide-react";
import type { CompanionSpeech, SpeechTone } from "../../lib/companionGuide";

interface AvatarThoughtBubbleProps {
  /** Exam-specific doubts to cycle through (examDoubts.ts). */
  doubts: string[];
  isDarkMode: boolean;
  /** Called with the visible doubt when the student clicks the bubble. */
  onAsk: (question: string) => void;
  /** What the companion is saying right now. Takes over from the doubts until it is null again. */
  speech?: (CompanionSpeech & { id: number }) | null;
  onSpeechAction?: () => void;
  /** Show nothing between lines, instead of the rotating doubts. */
  speechOnly?: boolean;
  /** Side the bubble grows from, so it never leaves the screen. */
  align?: "left" | "right";
  /** Called when the student points at or focuses the bubble. */
  onInterest?: () => void;
  className?: string;
}

/** Drawn slightly off square, like a quick pen line. Stretched to the words; the stroke keeps its width. */
const OUTLINE = "M20 6C70 1 190 0 250 5c15 2 19 14 19 40s-3 38-18 41c-60 5-170 5-230 1C6 84 4 71 5 45S6 8 20 6Z";
/** A second, lighter pass of the pen along the top and the right side. */
const SECOND_PASS = "M25 9.5C90 3 180 4 246 8.5c13 2 18 12 17.5 35";

/** The hand-drawn speech bubble behind the words, with a tail down to the companion's head. */
function SketchBubble({ isDarkMode, side, tint, tail = "below" }: { isDarkMode: boolean; side: "left" | "right"; tint?: string; tail?: "below" | "beside" }) {
  const ink = isDarkMode ? "#e2e8f0" : "#1e293b";
  const paper = isDarkMode ? "#1c1c1f" : "#ffffff";
  return (
    <span
      aria-hidden
      className={`absolute inset-0 -z-10 pointer-events-none ${
        isDarkMode ? "drop-shadow-[0_8px_12px_rgba(0,0,0,0.45)]" : "drop-shadow-[0_8px_12px_rgba(30,41,80,0.13)]"
      }`}
    >
      <svg viewBox="0 0 274 92" preserveAspectRatio="none" className="absolute inset-0 w-full h-full overflow-visible">
        {/* Colour printed a little out of line, as in an old comic; it carries the mood */}
        {tint && <path d={OUTLINE} fill={tint} transform="translate(4 4)" />}
        <path d={OUTLINE} fill={paper} stroke={ink} strokeWidth={2.2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <path d={SECOND_PASS} fill="none" stroke={ink} strokeWidth={0.9} strokeLinecap="round" opacity={0.5} vectorEffect="non-scaling-stroke" />
      </svg>
      {/* Overlaps the outline, so the bubble opens into its tail */}
      <svg
        viewBox="0 0 42 30"
        className={`absolute w-[42px] h-[30px] overflow-visible ${tail === "beside" ? "-left-[28px] top-1/2 -mt-1" : "-bottom-[20px]"}`}
        style={tail === "beside" ? { transform: "rotate(90deg)" } : { [side]: 30, transform: side === "right" ? "scaleX(-1)" : undefined }}
      >
        <path d="M10 1 34 1 34 6.5 10 6.5Z" fill={paper} />
        <path d="M10 5.5C10 13 7 21 2 27 14 23.5 27 15 34 5.5" fill={paper} stroke={ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

const TONE: Record<SpeechTone, { light: string; dark: string; accent: string }> = {
  friendly: { light: "#cfe3c4", dark: "#3b4a2b", accent: "text-[#4f8a3a] dark:text-[#c8e558]" },
  happy: { light: "#f3d9a4", dark: "#54451f", accent: "text-[#9a6a10] dark:text-[#f2cf7a]" },
  surprised: { light: "#c9d8f8", dark: "#2f3d63", accent: "text-[#3c5cad] dark:text-[#a9c0ff]" },
  angry: { light: "#f3b9b0", dark: "#653029", accent: "text-[#b23a2a] dark:text-[#ff9f92]" },
  alert: { light: "#cfe3c4", dark: "#3b4a2b", accent: "text-[#4f8a3a] dark:text-[#c8e558]" },
};

/** What the companion says: a bubble that pops in, sized to its words, with an optional button. */
export function SpeechBubble({ speech, isDarkMode, align, tail, maxWidth, onAction }: {
  speech: CompanionSpeech;
  isDarkMode: boolean;
  align: "left" | "right";
  /** Beside: the companion is to the left of the bubble, not below it. */
  tail?: "below" | "beside";
  /** The room there is, on a narrow screen. */
  maxWidth?: number;
  onAction?: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const tone = TONE[speech.tone];
  const side = align === "right" ? "right" : "left";
  const angry = speech.tone === "angry";
  return (
    <motion.div
      data-companion-speech={speech.tone}
      initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.86 }}
      animate={angry && !reduceMotion ? { opacity: 1, y: 0, scale: 1, x: [0, -4, 4, -3, 3, 0] } : { opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 24, x: { type: "tween", duration: 0.4 } }}
      style={{ transformOrigin: `${side} bottom`, ...(maxWidth ? { maxWidth } : {}) }}
      className={`pointer-events-auto relative isolate flex flex-col justify-center w-max min-w-[140px] max-w-[250px] sm:max-w-[292px] min-h-[64px] px-6 pt-3.5 pb-4 font-hand text-left ${
        isDarkMode ? "text-slate-100" : "text-slate-800"
      }`}
    >
      <SketchBubble isDarkMode={isDarkMode} side={side} tint={isDarkMode ? tone.dark : tone.light} tail={tail} />
      <p className="text-[17px] leading-[1.25] text-balance">{speech.text}</p>
      {speech.note && (
        <p className={`mt-1 flex items-center gap-1 text-[15px] leading-tight ${tone.accent}`}>
          <Gift className="w-3 h-3 shrink-0" aria-hidden /> {speech.note}
        </p>
      )}
      {speech.action && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1.5 self-start inline-flex items-center gap-1.5 h-7 px-3 rounded-full font-sans text-[12px] font-semibold cursor-pointer transition-colors bg-slate-900 text-white hover:bg-slate-700 dark:bg-[#c8e558] dark:text-slate-900 dark:hover:bg-[#d5ee70] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6ca855]"
        >
          {speech.action.id === "open-notifications" && <Bell className="w-3 h-3" aria-hidden />} {speech.action.label}
        </button>
      )}
    </motion.div>
  );
}

const THINK_MS = 1400;
const SHOW_MS = 6500;

/**
 * Hand-drawn bubble above the dashboard avatar: a short "thinking" beat (three dots), then one of the
 * exam's common doubts, then the next. Clicking sends the visible doubt to the AI tutor. It pauses
 * while hovered or focused so it never changes under the pointer.
 */
export const AvatarThoughtBubble: React.FC<AvatarThoughtBubbleProps> = ({
  doubts,
  isDarkMode,
  onAsk,
  onInterest,
  speech = null,
  onSpeechAction,
  speechOnly = false,
  align = "left",
  className = "",
}) => {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = React.useState(() => Math.floor(Math.random() * Math.max(doubts.length, 1)));
  const [thinking, setThinking] = React.useState(!reduceMotion);
  const [paused, setPaused] = React.useState(false);

  // Exam changed (new doubts list): start over from a fresh question.
  React.useEffect(() => {
    setIndex(Math.floor(Math.random() * Math.max(doubts.length, 1)));
  }, [doubts]);

  React.useEffect(() => {
    if (paused || speech || doubts.length === 0) return;
    const t = window.setTimeout(() => {
      if (thinking) {
        setThinking(false);
      } else {
        setIndex((i) => (i + 1) % doubts.length);
        if (!reduceMotion) setThinking(true);
      }
    }, thinking ? THINK_MS : SHOW_MS);
    return () => window.clearTimeout(t);
  }, [thinking, paused, speech, doubts.length, reduceMotion, index]);

  if (speech) {
    return (
      <div className={`pointer-events-none ${className}`}>
        {/* No exit animation: waiting for one leaves an old line on screen when lines change quickly */}
        <SpeechBubble key={speech.id} speech={speech} isDarkMode={isDarkMode} align={align} onAction={onSpeechAction} />
      </div>
    );
  }
  if (speechOnly || doubts.length === 0) return null;
  const question = doubts[index % doubts.length];

  return (
    <div className={`pointer-events-none ${className}`}>
      <motion.button
        type="button"
        onClick={() => !thinking && onAsk(question)}
        onMouseEnter={() => {
          setPaused(true);
          onInterest?.();
        }}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => {
          setPaused(true);
          onInterest?.();
        }}
        onBlur={() => setPaused(false)}
        aria-label={`Ask Sadhya: ${question}`}
        initial={reduceMotion ? false : { opacity: 0, y: 6, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className={`group pointer-events-auto relative isolate flex items-center w-[224px] sm:w-[252px] h-[88px] sm:h-[92px] text-left px-6 pt-0.5 pb-1.5 font-hand cursor-pointer rounded-[22px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6ca855]/60 dark:focus-visible:ring-[#c8e558]/60 ${
          isDarkMode ? "text-slate-200" : "text-slate-700"
        }`}
      >
        <SketchBubble isDarkMode={isDarkMode} side="left" />

        <AnimatePresence mode="wait" initial={false}>
          {thinking ? (
            <motion.span
              key="thinking"
              className="flex items-center justify-center gap-1 w-full h-[30px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              aria-hidden
            >
              {[0, 1, 2].map((d) => (
                <motion.span
                  key={d}
                  className={`w-1.5 h-1.5 rounded-full ${isDarkMode ? "bg-slate-300" : "bg-slate-700"}`}
                  animate={{ opacity: [0.3, 1, 0.3], y: [0, -2, 0] }}
                  transition={{ duration: 0.9, repeat: Infinity, delay: d * 0.15, ease: "easeInOut" }}
                />
              ))}
            </motion.span>
          ) : (
            <motion.span
              key={question}
              className="block"
              // Appears from left to right, as if it were being written
              initial={reduceMotion ? false : { clipPath: "inset(-10% 100% -20% 0%)" }}
              animate={{ clipPath: "inset(-10% -5% -20% 0%)" }}
              exit={{ opacity: 0, transition: { duration: 0.2 } }}
              transition={{ duration: 0.65, ease: "easeOut" }}
            >
              <span className="text-[16.5px] sm:text-[17.5px] leading-[1.18] line-clamp-2">
                {question}
              </span>
              <span className="mt-0.5 inline-flex items-center gap-0.5 text-[15.5px] leading-[1.2] text-[#467a33] dark:text-[#c8e558] underline decoration-wavy decoration-1 underline-offset-[3px]">
                Ask Sadhya <ArrowUpRight className="w-3 h-3" />
              </span>
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>
    </div>
  );
};
