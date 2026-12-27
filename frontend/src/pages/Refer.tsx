import { useState } from 'react';
import { Gift, Copy, Check, Loader2, Users, Share2, MessageCircle } from 'lucide-react';
import { useAuth } from '../lib/AuthContext';
import { useMyReferrals } from '../hooks/api/useReferrals';
import { cn } from '../lib/utils';
import { Underline } from '../components/landing/Annotate';

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141416]', className)}>
      {children}
    </div>
  );
}

function formatDate(value: unknown): string {
  let date: Date | null = null;
  if (typeof value === 'string' || typeof value === 'number') date = new Date(value);
  else if (value && typeof value === 'object' && '_seconds' in (value as any)) date = new Date((value as any)._seconds * 1000);
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function Refer() {
  const { user } = useAuth();
  const { data, isLoading, isError } = useMyReferrals();
  const [copied, setCopied] = useState(false);

  const link = user?.uid ? `${window.location.origin}/signup?ref=${user.uid}` : '';
  const rewardDays = data?.rewardRule?.referrerRewardDays ?? 7;
  const shareText = `Join me on Sadhya for exam prep! Sign up with my link and we both get ${rewardDays} days of Sadhya Pro (free, non-renewing): ${link}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const copy = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const nativeShare = async () => {
    if (!link) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Join me on Sadhya', text: shareText, url: link });
        return;
      } catch {
        // User cancelled or unsupported — fall back to copy
      }
    }
    await copy();
  };

  const summary = (data as any)?.summary as { totalReferred?: number; daysEarned?: number; remainingProDays?: number } | undefined;
  const totalReferred = summary?.totalReferred ?? data?.referrals.length ?? 0;
  const daysEarned = summary?.daysEarned ?? (data?.referrals.reduce((s, r) => s + (r.referrerRewardDays || 0), 0) ?? 0);
  const remainingProDays = summary?.remainingProDays ?? 0;

  return (
    <div className="max-w-[720px] mx-auto px-5 sm:px-6 py-8 space-y-6">
      <header>
        <p className="font-hand text-lg text-[#6ca855] dark:text-[#c8e558]">Dost ko bulao, dono ko {rewardDays} din Pro!</p>
        <h1 className="text-[24px] sm:text-[28px] font-semibold tracking-[-0.03em]">Invite <Underline>friends</Underline></h1>
        <p className="mt-1.5 text-[14px] text-slate-500 dark:text-gray-400">
          Share your personal link. When a friend verifies and completes signup, both accounts receive free, non-renewing Pro days.
        </p>
      </header>

      {isLoading && (
        <div className="flex items-center gap-2.5 text-[13.5px] text-slate-500 dark:text-gray-400 py-6">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> Loading…
        </div>
      )}

      {isError && (
        <Card className="p-5 border-red-500/30">
          <p className="text-[13.5px] text-red-800 dark:text-red-300">We couldn&rsquo;t load your referrals.</p>
        </Card>
      )}

      {data && (
        <>
          <Card className="p-6">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-xl bg-[#c8e558]/25 flex items-center justify-center shrink-0">
                <Gift className="w-5 h-5 text-[#5f7516] dark:text-[#c8e558]" strokeWidth={2} aria-hidden />
              </span>
              <div>
                {data.rewardRule.active ? (
                  <p className="text-[14.5px] font-semibold">
                    You get {data.rewardRule.referrerRewardDays} days of Pro, they get {data.rewardRule.referredRewardDays}
                  </p>
                ) : (
                  <p className="text-[14.5px] font-semibold text-slate-500 dark:text-gray-400">
                    Referral rewards are paused right now
                  </p>
                )}
                <p className="text-[12.5px] text-slate-500 dark:text-gray-400">Free access — never auto-renews, no card required.</p>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  readOnly
                  value={link}
                  onClick={(e) => e.currentTarget.select()}
                  aria-label="Your personal referral link"
                  className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-white/[0.04] text-[12.5px] font-mono overflow-x-auto"
                />
                <button
                  onClick={copy}
                  className="shrink-0 inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[13px] font-semibold cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4" strokeWidth={2} aria-hidden /> : <Copy className="w-4 h-4" strokeWidth={2} aria-hidden />}
                  {copied ? 'Copied' : 'Copy link'}
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-[#25D366]/15 text-[#128C7E] dark:text-[#66e595] border border-[#25D366]/30 text-[13px] font-semibold hover:bg-[#25D366]/20 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden />
                  Share on WhatsApp
                </a>
                <button
                  type="button"
                  onClick={nativeShare}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-slate-200 dark:border-white/12 text-slate-700 dark:text-slate-200 text-[13px] font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <Share2 className="w-4 h-4" aria-hidden />
                  Share
                </button>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2.5 pt-4 border-t border-slate-100 dark:border-white/[0.08]">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Friends joined</p>
                <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">{totalReferred}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Days earned</p>
                <p className="text-lg font-bold text-[#5f7516] dark:text-[#c8e558] tabular-nums">{daysEarned}d</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Pro days left</p>
                <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">{remainingProDays}d</p>
              </div>
            </div>
          </Card>

          <section>
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.11em] text-slate-500 dark:text-gray-400 mb-3">
              People you&rsquo;ve referred ({data.referrals.length})
            </h2>
            {data.referrals.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/12 p-8 text-center">
                <Users className="w-5 h-5 mx-auto text-slate-400 dark:text-gray-500" strokeWidth={1.9} aria-hidden />
                <p className="mt-3 text-[13.5px] text-slate-500 dark:text-gray-400">Nobody yet — share your link above.</p>
              </div>
            ) : (
              <Card>
                {data.referrals.map((r: any) => {
                  const friendName: string = (r.referredName || '').trim() || 'Fellow Scholar';
                  const initials = friendName.split(/\s+/).map((w: string) => w[0]).join('').slice(0, 2).toUpperCase() || 'SS';
                  return (
                    <div key={r.id} className="flex items-center gap-3 px-5 py-3.5 border-b border-slate-100 dark:border-white/[0.06] last:border-0">
                      <span className="w-8 h-8 shrink-0 rounded-full bg-slate-100 dark:bg-white/[0.08] flex items-center justify-center text-[11px] font-semibold text-slate-600 dark:text-gray-300">
                        {initials}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-medium truncate">{friendName}</p>
                        <p className="text-[11.5px] text-slate-500 dark:text-gray-400">{formatDate(r.createdAt)}</p>
                      </div>
                      <span className="text-[12.5px] font-semibold text-[#5f7516] dark:text-[#c8e558] shrink-0">
                        +{r.referrerRewardDays}d Pro
                      </span>
                    </div>
                  );
                })}
              </Card>
            )}
          </section>
        </>
      )}
    </div>
  );
}
