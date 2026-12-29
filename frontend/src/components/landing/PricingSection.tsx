import { useId, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../lib/AuthContext';
import { cn } from '../../lib/utils';
import {
  PRO_MONTHLY_INR,
  PRO_YEARLY_PER_MONTH_INR,
  PRO_YEARLY_TOTAL_INR,
  PRO_REGULAR_MONTHLY_INR,
} from '../../lib/siteConfig';
import { Underline } from './Annotate';
import { tellDuo } from '../../lib/landingGuide/events';

/**
 * The two plans, Free and Pro, as one rate sheet.
 *
 * Both plans run the same product; the server only ever meters HOW MUCH of it (PLAN_LIMITS in
 * backend-firestore/src/services/entitlement.service.ts). So there are no feature-tick cards
 * here: the amounts sit side by side on shared rows, and Pro is the lime column running through.
 *
 * Every figure below must match PLAN_LIMITS. Do not add a "Pro only" row unless the server
 * actually enforces it.
 */

type Billing = 'monthly' | 'yearly';

interface Row {
  label: string;
  free: string;
  freeNote: string;
  pro: string;
  proNote: string;
}

const ROWS: Row[] = [
  { label: 'Messages to the AI tutor', free: '100', freeNote: 'about 3 a day', pro: '2,000', proNote: 'about 65 a day' },
  { label: 'Talking to the tutor by voice', free: '15 min', freeNote: 'one short session', pro: '5 hours', proNote: '10 minutes every day' },
  { label: 'PDFs and notes you upload', free: '5', freeNote: 'up to 10 MB each', pro: '100', proNote: 'up to 50 MB each' },
  { label: 'AI mock tests', free: '3', freeNote: 'one every ten days', pro: '1,000', proNote: 'more than you can sit' },
  { label: 'Podcast episodes from your topics', free: '1', freeNote: 'to try it out', pro: '25', proNote: 'nearly one a day' },
];

const SAME_ON_BOTH = [
  'Previous year question practice',
  'Community, study circles and peer chat',
  'Step-by-step working in answers',
  'Photo a question to solve it',
  'English, Hindi and Hinglish',
];

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/** Shared cell padding, so the three columns stay on one grid at every width. */
const CELL = 'px-3 sm:px-6 lg:px-8';
const PRO = 'bg-[#c8e558] text-slate-900';

function Amount({ plan, value, note, pro }: { plan: string; value: string; note: string; pro?: boolean }) {
  return (
    <div className={cn(CELL, 'border-t py-4 sm:py-5', pro ? cn(PRO, 'border-black/10') : 'border-slate-200 dark:border-white/10')}>
      <span className="sr-only">{plan}: </span>
      <span
        className={cn(
          'block tabular-nums tracking-[-0.03em] leading-[24px] sm:leading-[32px] whitespace-nowrap',
          pro ? 'text-[22px] sm:text-[30px] font-semibold' : 'text-[20px] sm:text-[26px] font-medium text-slate-700 dark:text-gray-200',
        )}
      >
        {value}
      </span>
      <span className={cn('mt-1.5 block text-[12px] sm:text-[13px] leading-snug', pro ? 'text-slate-900/75' : 'text-slate-500 dark:text-gray-400')}>
        {note}
      </span>
    </div>
  );
}

function PassOption({
  name, checked, onSelect, title, price, children,
}: {
  name: string; checked: boolean; onSelect: () => void; title: string; price: string; children: ReactNode;
}) {
  return (
    <label className="flex cursor-pointer touch-manipulation items-center gap-3 border-t border-black/15 py-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-slate-900">
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="sr-only" />
      <span
        aria-hidden
        className={cn(
          'h-4 w-4 shrink-0 rounded-full border-slate-900 transition-[border-width] duration-150 motion-reduce:transition-none',
          checked ? 'border-[5px] bg-[#c8e558]' : 'border-[1.5px] opacity-60',
        )}
      />
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] font-semibold">{title}</span>
        <span className="block text-[12.5px] text-slate-900/75">{children}</span>
      </span>
      <span className="text-[15px] font-semibold tabular-nums">{price}</span>
    </label>
  );
}

export default function PricingSection({
  id = 'pricing',
  headingAs: Heading = 'h2',
  showComparison = true,
  headingFooter,
}: {
  id?: string;
  headingAs?: 'h1' | 'h2';
  /** Adds the "same on both plans" rows under the amounts. Off on the landing page. */
  showComparison?: boolean;
  /** Stands at the bottom of the heading's column on wide screens. */
  headingFooter?: ReactNode;
}) {
  const { user, role } = useAuth();
  const [billing, setBilling] = useState<Billing>('yearly');
  const passName = useId();
  const choose = (next: Billing) => {
    setBilling(next);
    tellDuo({ type: 'billing-chosen', billing: next });
  };

  const yearly = billing === 'yearly';
  const perMonth = yearly ? PRO_YEARLY_PER_MONTH_INR : PRO_MONTHLY_INR;
  const payNow = yearly ? PRO_YEARLY_TOTAL_INR : PRO_MONTHLY_INR;
  const yearlySaving = PRO_MONTHLY_INR * 12 - PRO_YEARLY_TOTAL_INR;
  const PlanName = Heading === 'h1' ? 'h2' : 'h3';

  return (
    <section id={id} className="scroll-mt-16 max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-24">
      <div className="grid grid-cols-[minmax(0,1.05fr)_minmax(0,0.9fr)_minmax(0,1.05fr)] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.8fr)_minmax(0,1.05fr)]">
        {/* ── Heading ── */}
        <div className={cn('col-span-3 lg:col-span-1 lg:pr-10', headingFooter ? 'lg:flex lg:flex-col' : 'lg:pb-12')}>
          <Heading className="text-[32px] sm:text-[40px] lg:text-[44px] leading-[1.1] font-semibold tracking-[-0.035em] text-balance">
            Same Sadhya. Pro gives you <Underline>more of it.</Underline>
          </Heading>
          <p className="mt-5 max-w-[34rem] text-[15px] sm:text-[16.5px] leading-relaxed text-slate-600 dark:text-gray-300">
            Both plans use the same tutor, the same notebooks and the same question bank.
            The only difference is how much you can use each month.
          </p>
          {/* Room for what they say, so it never lies over the text */}
          {headingFooter && <div className="hidden lg:block flex-1 min-h-[96px]" />}
          {headingFooter}
        </div>

        {/* ── Free ── */}
        <div className="col-span-3 mt-9 flex items-end justify-between gap-6 pb-7 lg:col-span-1 lg:mt-0 lg:flex-col lg:items-stretch lg:justify-start lg:px-8 lg:pb-8 lg:pt-8">
          <div>
            <PlanName className="text-[17px] font-semibold tracking-[-0.01em]">Free</PlanName>
            <p className="mt-2 text-[44px] lg:mt-3 lg:text-[56px] leading-none font-medium tracking-[-0.045em]">₹0</p>
            <p className="mt-2 text-[13.5px] text-slate-500 dark:text-gray-400">Always. No card needed.</p>
          </div>
          <Link
            to={user ? (role === 'teacher' ? '/teach' : '/dashboard') : '/signup'}
            data-duo="plan-free"
            className="inline-flex h-12 shrink-0 items-center justify-center rounded-lg border border-slate-900 px-5 text-[14.5px] font-semibold transition-colors hover:bg-slate-900 hover:text-white dark:border-white/60 dark:hover:bg-white dark:hover:text-slate-900 touch-manipulation lg:mt-auto lg:mb-[29px]"
          >
            {user ? 'Go to dashboard' : 'Start free'}
          </Link>
        </div>

        {/* ── Pro ── */}
        <div className={cn(PRO, 'col-span-3 rounded-2xl rounded-br-none px-5 py-7 sm:px-8 sm:py-8 lg:col-span-1 lg:rounded-b-none')}>
          <PlanName className="text-[17px] font-semibold tracking-[-0.01em]">Pro</PlanName>
          <p className="mt-2 flex items-end gap-2.5 lg:mt-3">
            <span className="text-[60px] lg:text-[72px] leading-none font-semibold tracking-[-0.055em] tabular-nums">
              {inr(perMonth)}
            </span>
            <span className="pb-1.5 text-[14px] leading-tight lg:pb-2">
              <span className="sr-only">instead of </span>
              <s className="block text-slate-900/70">{inr(PRO_REGULAR_MONTHLY_INR)}</s>
              a month
            </span>
          </p>
          <fieldset data-duo="plan-billing" className="mt-6 border-b border-black/15">
            <legend className="pb-2.5 text-[13px] text-slate-900/75">Launch price. How long do you need it?</legend>
            <PassOption
              name={passName} checked={yearly} onSelect={() => choose('yearly')}
              title="12 months" price={inr(PRO_YEARLY_TOTAL_INR)}
            >
              {inr(yearlySaving)} less than paying monthly
            </PassOption>
            <PassOption
              name={passName} checked={!yearly} onSelect={() => choose('monthly')}
              title="1 month" price={inr(PRO_MONTHLY_INR)}
            >
              Good for the last stretch before an exam
            </PassOption>
          </fieldset>
          <Link
            to={`/checkout?plan=pro&billing=${billing}`}
            data-duo="plan-pro"
            className="mt-6 flex h-12 items-center justify-center rounded-lg bg-slate-900 px-5 text-[15px] font-semibold text-white transition-colors hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 touch-manipulation"
          >
            Get Pro for {inr(payNow)}
          </Link>
          <p className="mt-3 text-[12.5px] leading-snug text-slate-900/75">
            You pay once. It never renews by itself.
          </p>
        </div>

        {/* ── Amounts ── */}
        <div className="flex items-end pb-3 pt-6 pr-3 text-[13px] sm:text-[14px] font-semibold lg:pt-4">Every month you get</div>
        <div className={cn(CELL, 'flex items-end pb-3 pt-6 text-[13px] sm:text-[14px] font-semibold lg:pt-4')}><span className="lg:sr-only">Free</span></div>
        <div className={cn(CELL, PRO, 'flex items-end pb-3 pt-6 text-[13px] sm:text-[14px] font-semibold lg:pt-4 lg:-mt-px')}><span className="lg:sr-only">Pro</span></div>

        {ROWS.map((row, i) => (
          <div key={row.label} className="contents">
            <div className="border-t border-slate-200 py-4 pr-3 text-[13.5px] sm:py-5 sm:text-[16px] leading-snug sm:leading-[32px] text-slate-800 dark:border-white/10 dark:text-gray-100">
              {row.label}
            </div>
            <Amount plan="Free" value={row.free} note={row.freeNote} />
            <div className={cn('flex flex-col', i === ROWS.length - 1 && !showComparison && 'overflow-hidden rounded-b-2xl')}>
              <div className="flex-1 bg-[#c8e558]">
                <Amount plan="Pro" value={row.pro} note={row.proNote} pro />
              </div>
            </div>
          </div>
        ))}

        {showComparison && SAME_ON_BOTH.map((label, i) => (
          <div key={label} className="contents">
            <div className="border-t border-slate-200 py-3.5 pr-3 text-[13.5px] sm:text-[15px] leading-snug text-slate-800 dark:border-white/10 dark:text-gray-100">
              {label}
            </div>
            <div className={cn(CELL, 'border-t border-slate-200 py-3.5 text-[13px] sm:text-[14.5px] text-slate-600 dark:border-white/10 dark:text-gray-300')}>
              <span className="sr-only">Free: </span>Included
            </div>
            <div className={cn(CELL, PRO, 'border-t border-black/10 py-3.5 text-[13px] sm:text-[14.5px]', i === SAME_ON_BOTH.length - 1 && 'rounded-b-2xl')}>
              <span className="sr-only">Pro: </span>Included
            </div>
          </div>
        ))}
      </div>

      {/* ── Terms ── */}
      <div className="mt-8 max-w-[44rem] space-y-2 text-[13.5px] leading-relaxed text-slate-600 dark:text-gray-300">
        {!showComparison && (
          <p>
            Previous year questions, community and study circles are open on both plans.{' '}
            <Link to="/pricing" className="font-medium underline underline-offset-4 hover:text-slate-900 dark:hover:text-white">
              Pricing questions, answered
            </Link>
          </p>
        )}
        <p>
          Pay by UPI, card or netbanking through Razorpay. If Pro isn&rsquo;t for you, ask within 7 days for a{' '}
          <Link to="/refunds" className="font-medium underline underline-offset-4 hover:text-slate-900 dark:hover:text-white">
            full refund
          </Link>
          .{' '}
          <Link to="/terms" className="font-medium underline underline-offset-4 hover:text-slate-900 dark:hover:text-white">
            Terms
          </Link>
        </p>
      </div>
    </section>
  );
}
