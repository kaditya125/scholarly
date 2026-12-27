import { VideoOff, X } from "lucide-react";

interface GroupCallModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  isGroup?: boolean;
}

/**
 * Honest placeholder while real-time group audio/video rooms are not yet connected.
 * Previously this modal rendered hardcoded Unsplash stock photos and a fake 38:00 timer
 * implying a live call was connected.
 */
export function GroupCallModal({
  isOpen,
  onClose,
  title,
  subtitle = "Study Room Audio & Video",
}: GroupCallModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="group-call-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161619] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
              <VideoOff className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="group-call-modal-title"
                className="text-[16px] font-semibold text-slate-900 dark:text-white"
              >
                {subtitle}
              </h2>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                {title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-4 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
          Live audio and video calling inside study groups and direct messages is not enabled yet.
          Continue using text messages in this thread for now.
        </p>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-[#c8e558] dark:text-slate-950 text-[13px] font-semibold hover:opacity-90 transition-opacity"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
