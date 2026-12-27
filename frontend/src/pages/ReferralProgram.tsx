import { type ReactNode, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Gift, Users, ArrowRight, Sparkles } from 'lucide-react';
import SiteHeader from '../components/landing/SiteHeader';
import SkyAmbience from '../components/landing/sky';
import SiteFooter from '../components/landing/SiteFooter';
import { useSeo } from '../lib/useSeo';
import { useAuth } from '../lib/AuthContext';
import { SITE } from '../lib/siteConfig';
import ReferralBackground from '../components/landing/ReferralBackground';
import { useReducedMotion, motion } from 'motion/react';
import { Underline } from '../components/landing/Annotate';

const EASE = [0.16, 1, 0.3, 1] as const;

function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const reduced = useReducedMotion();
  if (reduced) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.5, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
}

export default function ReferralProgram() {
  const { user, role } = useAuth();

  useSeo({
    title: `Refer a Friend — ${SITE.name}`,
    description: `Invite friends to ${SITE.name}. When they verify and finish signing up, both accounts receive 7 days of free, non-renewing Pro access.`,
    url: `${SITE.url}/referral-program`,
  });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const referralAppPath = role === 'teacher' ? '/teach/referrals' : '/refer';

  return (
    <div className="relative min-h-screen bg-[#faf9f5] dark:bg-[#0b0b0c] text-slate-900 dark:text-white antialiased flex flex-col overflow-hidden">
      <SkyAmbience />
      <ReferralBackground />
      <div className="relative z-10 flex flex-col flex-1">
        <SiteHeader />

        <main className="flex-1">
          <section className="max-w-[820px] mx-auto px-5 sm:px-8 pt-8 sm:pt-12 pb-16 sm:pb-24">
            <Reveal>
              <div className="text-center max-w-2xl mx-auto">
                <p className="font-hand text-xl sm:text-2xl text-[#6ca855] dark:text-[#c8e558] mb-2">
                  Dost ko bulao, dono ko 7 din Pro.
                </p>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#8ba32b]/30 bg-[#c8e558]/15 text-[#526510] dark:text-[#c8e558] text-[12.5px] font-semibold tracking-[0.02em] mb-4">
                  <Gift className="w-3.5 h-3.5" aria-hidden />
                  Referral Reward
                </span>
                <h1 className="text-[32px] sm:text-[42px] leading-[1.12] font-semibold tracking-[-0.03em]">
                  Study together. <br className="hidden sm:block" /> Unlock <Underline>Pro together</Underline>.
                </h1>
                <p className="mt-5 text-[15.5px] sm:text-[17px] leading-relaxed text-slate-600 dark:text-gray-400">
                  Share your personal invite link with classmates preparing for exams. The moment they verify and finish signing up, both accounts receive <strong>7 days of free Sadhya Pro</strong> — no card, no auto-renewal.
                </p>
              </div>
            </Reveal>

            <Reveal delay={0.1}>
              <div className="mt-10 grid sm:grid-cols-2 gap-5">
                <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141416] p-6 sm:p-7">
                  <div className="w-10 h-10 rounded-xl bg-[#c8e558]/20 flex items-center justify-center text-[#526510] dark:text-[#c8e558] mb-4">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <span className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-gray-400">
                    For Students
                  </span>
                  <h2 className="mt-2 text-[21px] font-semibold">7 days Pro for both of you</h2>
                  <p className="mt-2.5 text-[14px] leading-relaxed text-slate-600 dark:text-gray-400">
                    Applied automatically after your friend verifies their email and finishes account setup. Rewards stack on top of existing access and never auto-charge.
                  </p>
                  <ul className="mt-5 space-y-2 text-[13.5px] text-slate-600 dark:text-gray-300">
                    <li className="flex items-center gap-2.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#8ba32b] dark:bg-[#c8e558]" /> One-tap WhatsApp &amp; link sharing
                    </li>
                    <li className="flex items-center gap-2.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#8ba32b] dark:bg-[#c8e558]" /> Track friends who joined &amp; days earned
                    </li>
                    <li className="flex items-center gap-2.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#8ba32b] dark:bg-[#c8e558]" /> Free, non-renewing Pro days
                    </li>
                  </ul>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141416] p-6 sm:p-7">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-700 dark:text-slate-200 mb-4">
                    <Users className="w-5 h-5" />
                  </div>
                  <span className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-gray-400">
                    For Teachers
                  </span>
                  <h2 className="mt-2 text-[21px] font-semibold">Same 7-day Pro reward today</h2>
                  <p className="mt-2.5 text-[14px] leading-relaxed text-slate-600 dark:text-gray-400">
                    Cash referral payouts via bank transfer are <strong>not built yet</strong>. Right now, verified teacher referrals follow the same reward as students: 7 days of free Pro access for both accounts.
                  </p>
                  <p className="mt-4 text-[12.5px] text-slate-500 dark:text-gray-500">
                    See full teacher availability on{' '}
                    <Link to="/for-teachers" className="underline text-slate-700 dark:text-gray-300">
                      For Teachers
                    </Link>.
                  </p>
                </div>
              </div>
            </Reveal>

            <Reveal delay={0.18}>
              <div className="mt-12 text-center">
                <h2 className="text-[20px] font-semibold">
                  {user ? 'Your personal referral link is ready' : 'Ready to share Sadhya?'}
                </h2>
                <p className="mt-2 text-[14.5px] text-slate-600 dark:text-gray-400">
                  {user
                    ? 'Open your referral dashboard to copy or share your link on WhatsApp.'
                    : 'Sign in to get your personal invite link and track earned Pro days.'}
                </p>
                <div className="mt-6">
                  <Link
                    to={user ? referralAppPath : '/signin'}
                    className="group inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl bg-[#c8e558] hover:bg-[#bcd94c] active:bg-[#b0cd40] text-slate-900 text-[14.5px] font-semibold transition-colors"
                  >
                    {user ? 'Open my referral link' : 'Log in to get your link'}
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" strokeWidth={2.25} />
                  </Link>
                </div>
              </div>
            </Reveal>
          </section>
        </main>
      </div>
      <div className="relative z-10">
        <SiteFooter />
      </div>
    </div>
  );
}
