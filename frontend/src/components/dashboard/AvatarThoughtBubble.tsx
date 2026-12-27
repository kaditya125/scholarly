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

/** Cloud outline, stretched to the bubble with a non-scaling stroke so the puffs stay crisp at any size. */
const CLOUD_PATH =
  "M38 90 C16 92 4 76 14 62 C0 52 6 30 28 30 C28 12 54 4 70 14 C82 0 114 -2 126 12 C140 0 172 2 178 18 C202 12 234 26 224 48 C240 60 230 88 204 86 C196 100 164 102 150 92 C132 102 102 102 88 92 C72 102 46 100 38 90 Z";

const TONE: Record<SpeechTone, { light: string; dark: string; accent: string }> = {
  friendly: { light: "#cfe3c4", dark: "#3b4a2b", accent: "text-[#4f8a3a] dark:text-[#c8e558]" },
  happy: { light: "#f3d9a4", dark: "#54451f", accent: "text-[#9a6a10] dark:text-[#f2cf7a]" },
  surprised: { light: "#c9d8f8", dark: "#2f3d63", accent: "text-[#3c5cad] dark:text-[#a9c0ff]" },
  angry: { light: "#f3b9b0", dark: "#653029", accent: "text-[#b23a2a] dark:text-[#ff9f92]" },
  alert: { light: "#cfe3c4", dark: "#3b4a2b", accent: "text-[#4f8a3a] dark:text-[#c8e558]" },
};

/** What the companion says: a cloud that pops in, sized to its words, with an optional button. */
function SpeechCloud({ speech, isDarkMode, align, onAction }: {
  speech: CompanionSpeech;
  isDarkMode: boolean;
  align: "left" | "right";
  onAction?: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const tone = TONE[speech.tone];
  const paint = { backgroundColor: isDarkMode ? "#1c1c1f" : "#ffffff", borderColor: isDarkMode ? tone.dark : tone.light };
  const side = align === "right" ? "right" : "left";
  const angry = speech.tone === "angry";
  return (
    <motion.div
      data-companion-speech={speech.tone}
      initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.86 }}
      animate={angry && !reduceMotion ? { opacity: 1, y: 0, scale: 1, x: [0, -4, 4, -3, 3, 0] } : { opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 24, x: { type: "tween", duration: 0.4 } }}
      style={{ transformOrigin: `${side} bottom` }}
      className={`pointer-events-auto relative isolate flex flex-col justify-center w-max min-w-[190px] max-w-[250px] sm:max-w-[292px] min-h-[84px] px-8 pt-5 pb-4 text-left ${
        isDarkMode ? "text-slate-100" : "text-slate-800"
      }`}
    >
      <svg
        aria-hidden
        viewBox="0 0 240 100"
        preserveAspectRatio="none"
        className={`absolute inset-0 w-full h-full -z-10 overflow-visible ${
          isDarkMode ? "drop-shadow-[0_5px_12px_rgba(0,0,0,0.45)]" : "drop-shadow-[0_5px_12px_rgba(15,23,42,0.12)]"
        }`}
      >
        <path vectorEffect="non-scaling-stroke" strokeWidth={2} style={{ fill: paint.backgroundColor, stroke: paint.borderColor }} d={CLOUD_PATH} />
      </svg>
      <p className="text-[13px] leading-[1.4] font-medium text-balance">{speech.text}</p>
      {speech.note && (
        <p className={`mt-1 flex items-center gap-1 text-[11.5px] font-semibold ${tone.accent}`}>
          <Gift className="w-3 h-3 shrink-0" aria-hidden /> {speech.note}
        </p>
      )}
      {speech.action && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1.5 self-start inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-[12px] font-semibold cursor-pointer transition-colors bg-slate-900 text-white hover:bg-slate-700 dark:bg-[#c8e558] dark:text-slate-900 dark:hover:bg-[#d5ee70] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6ca855]"
        >
          <Bell className="w-3 h-3" aria-hidden /> {speech.action.label}
        </button>
      )}
      {/* Cloud tail: two shrinking puffs down to the companion's head */}
      <span aria-hidden style={{ ...paint, [side]: 26 }} className="absolute -bottom-[7px] w-3.5 h-3.5 rounded-full border-2" />
      <span aria-hidden style={{ ...paint, [side]: 18 }} className="absolute -bottom-[17px] w-2 h-2 rounded-full border-2" />
    </motion.div>
  );
}

const THINK_MS = 1400;
const SHOW_MS = 6500;

/**
 * Thought bubble above the dashboard avatar: a short "thinking" beat (three dots), then one of the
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
        <SpeechCloud key={speech.id} speech={speech} isDarkMode={isDarkMode} align={align} onAction={onSpeechAction} />
      </div>
    );
  }
  if (speechOnly || doubts.length === 0) return null;
  const question = doubts[index % doubts.length];

  const surface = isDarkMode
    ? "bg-[#1c1c1f] border-white/15"
    : "bg-white border-slate-200";
  const cloudPaint = isDarkMode
    ? "fill-[#1c1c1f] stroke-white/15 group-hover:stroke-white/30"
    : "fill-white stroke-slate-200 group-hover:stroke-slate-300";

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
        className={`group pointer-events-auto relative isolate flex items-center w-[224px] sm:w-[252px] h-[88px] sm:h-[92px] text-left pl-7 pr-6 pt-2 pb-1.5 cursor-pointer rounded-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6ca855]/60 dark:focus-visible:ring-[#c8e558]/60 ${
          isDarkMode ? "text-slate-200" : "text-slate-700"
        }`}
      >
        {/* Cloud outline. Stretched to the button with a non-scaling 1px stroke, so the puffs stay
            crisp at both widths; the soft shadow lifts it off either theme's background. */}
        <svg
          aria-hidden
          viewBox="0 0 240 100"
          preserveAspectRatio="none"
          className={`absolute inset-0 w-full h-full -z-10 transition-colors ${cloudPaint} ${
            isDarkMode ? "drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]" : "drop-shadow-[0_2px_6px_rgba(15,23,42,0.08)]"
          }`}
        >
          <path
            vectorEffect="non-scaling-stroke"
            strokeWidth={1}
            d={CLOUD_PATH}
          />
        </svg>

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
                  className={`w-1.5 h-1.5 rounded-full ${isDarkMode ? "bg-slate-400" : "bg-slate-400"}`}
                  animate={{ opacity: [0.3, 1, 0.3], y: [0, -2, 0] }}
                  transition={{ duration: 0.9, repeat: Infinity, delay: d * 0.15, ease: "easeInOut" }}
                />
              ))}
            </motion.span>
          ) : (
            <motion.span
              key={question}
              className="block"
              initial={reduceMotion ? false : { opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -3 }}
              transition={{ duration: 0.2 }}
            >
              <span className="block text-[12px] sm:text-[12.5px] leading-[1.35] font-medium line-clamp-2">
                {question}
              </span>
              <span className="mt-0.5 inline-flex items-center gap-0.5 text-[11px] font-medium text-[#6ca855] dark:text-[#c8e558] opacity-80 group-hover:opacity-100">
                Ask Sadhya <ArrowUpRight className="w-3 h-3" />
              </span>
            </motion.span>
          )}
        </AnimatePresence>

        {/* Thought-cloud tail: two shrinking puffs trailing down toward the avatar's head. */}
        <span aria-hidden className={`absolute -bottom-[7px] left-6 w-3 h-3 rounded-full border ${surface}`} />
        <span aria-hidden className={`absolute -bottom-[16px] left-3.5 w-[7px] h-[7px] rounded-full border ${surface}`} />
      </motion.button>
    </div>
  );
};
