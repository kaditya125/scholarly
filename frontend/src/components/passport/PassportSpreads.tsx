import React, { useMemo, useState } from 'react';
import { Flag, Moon, Sun, Sunrise, Sunset, Check, ArrowUpRight, MessageSquare } from 'lucide-react';
import { passportAudio } from './pageFlipSound';
import { cn } from '../../lib/utils';
import type { PassportFeaturedItem, StudentPassportData } from '../../types/passport.types';
import {
  BookSpineRow,
  CenterBindingStitches,
  DieCutBookSticker,
  ExitInkStamp,
  GoldRenewalSeal,
  HalftonePortrait,
  HelloNameSticker,
  PostageStamp,
  SadhyaDotMatrixEmblem,
  SpreadPageTag,
  VerticalEdgeWatermark,
  VintagePostcardSticker,
} from './PassportAssets';

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 10_000) return `${Math.round(value / 1_000)}K`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toLocaleString('en-IN');
}

function monthDayTicksForYear(year: number, dailyHeatmap: StudentPassportData['yearActivity']['dailyHeatmap']) {
  const byMonth: { label: string; days: number[] }[] = [
    'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
    'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
  ].map((label) => ({ label, days: [] }));

  for (const d of dailyHeatmap) {
    if (!d.date.startsWith(`${year}-`)) continue;
    const m = Number(d.date.slice(5, 7)) - 1;
    if (m >= 0 && m < 12) {
      byMonth[m].days.push(d.level);
    }
  }
  return byMonth;
}

/* ── Front Closed Leather Cover (390 × 520) ───────────────────────────────── */
export function FrontCover({
  data,
  onOpen,
  tiltStyle,
}: {
  data: StudentPassportData;
  onOpen?: () => void;
  tiltStyle?: React.CSSProperties;
}) {
  return (
    <div
      className="relative w-[390px] h-[520px] select-none cursor-pointer group"
      style={tiltStyle}
      onClick={onOpen}
      role="button"
      tabIndex={0}
      aria-label="Open Sadhya Study Passport"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen?.();
        }
      }}
    >
      {/* Peeking vintage postcard tab behind top edge */}
      <div className="absolute -top-8 left-[58px] w-[116px] h-[54px] rounded-t-[6px] bg-gradient-to-b from-[#9ac5d9] via-[#e2eee9] to-[#f4efe5] border border-white/80 shadow-md -rotate-[4deg] px-2.5 pt-1.5 z-0 pointer-events-none">
        <div className="passport-font-serif italic text-[13px] text-[#173342] leading-none">
          Greetings from
        </div>
      </div>

      {/* Peeking vinyl sticker behind right-middle edge */}
      <div className="absolute top-[168px] -right-4 w-[36px] h-[116px] rounded-r-[14px] bg-[#faf7f0] border-[2.5px] border-white shadow-lg rotate-[4deg] z-0 flex items-center justify-center pointer-events-none">
        <div className="w-5 h-20 rounded-full bg-gradient-to-b from-[#f1cb4d] via-[#f26c69] to-[#3a57db] opacity-90" />
      </div>

      {/* Peeking red HELLO sticker behind bottom-right edge */}
      <div className="absolute bottom-[38px] -right-5 w-[42px] h-[82px] rounded-r-[8px] bg-[#df5250] border-[2.5px] border-white shadow-lg rotate-[7deg] z-0 pointer-events-none" />

      {/* Main Pebbled Cobalt Leather Cover (clean exact match) */}
      <div className="relative z-10 w-full h-full rounded-l-[6px] rounded-r-[18px] leather-cover-cobalt overflow-hidden flex flex-col justify-between p-6">
        {/* Embossed vertical spine hinge groove on left */}
        <div className="absolute top-0 bottom-0 left-[22px] w-[10px] leather-spine-left pointer-events-none" />

        {/* Subtle interactive specular sheen sweeping over leather */}
        <div
          className="absolute inset-0 pointer-events-none opacity-45 transition-opacity duration-500 group-hover:opacity-65"
          style={{
            background:
              'linear-gradient(122deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.0) 38%, rgba(255,255,255,0.08) 68%, rgba(0,0,0,0.18) 100%)',
          }}
        />

        {/* Ambient moving foil sheen sweep */}
        <div className="leather-foil-sheen pointer-events-none absolute inset-y-0 w-[110px] z-10" />

        {/* Top Header Row: micro SADHYA | bold stacked STUDY / PASSPORT | 2026 */}
        <div className="relative z-10 flex items-start justify-between pl-6 pr-1 pt-1">
          <span className="passport-font-mono text-[8.5px] font-semibold tracking-[0.14em] foil-text uppercase pt-1.5">
            SADHYA
          </span>
          <div className="text-center leading-[0.98] py-0.5">
            <div className="passport-font-sans font-extrabold text-[29px] tracking-[-0.02em] text-white/95 drop-shadow-[0_1px_0_rgba(12,18,52,0.5)] uppercase">
              STUDY
            </div>
            <div className="passport-font-sans font-extrabold text-[29px] tracking-[-0.02em] text-white/95 drop-shadow-[0_1px_0_rgba(12,18,52,0.5)] uppercase">
              PASSPORT
            </div>
          </div>
          <span className="passport-font-mono text-[8.5px] font-semibold tracking-[0.12em] foil-text pt-1.5">
            {data.year}
          </span>
        </div>

        {/* Center Shimmering Dense Dot-Matrix Sadhya Peak Emblem */}
        <div className="relative z-10 pl-5 flex items-center justify-center my-auto">
          <div className="w-[238px] h-[220px] drop-shadow-[0_1px_1px_rgba(12,18,52,0.45)] transition-transform duration-500 group-hover:scale-[1.03]">
            <SadhyaDotMatrixEmblem variant="foil" />
          </div>
        </div>

        {/* Quiet Bottom Foil Student Name */}
        <div className="relative z-10 pl-6 text-center pb-2">
          <div className="passport-font-sans text-[10.5px] font-semibold tracking-[0.18em] text-white/90 uppercase truncate">
            {data.identity.displayName}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Back Closed Leather Cover (ultra-minimalist, exact match) ────────────── */
export function BackCover({
  data,
  onRestart,
}: {
  data: StudentPassportData;
  onRestart?: () => void;
}) {
  const nextYear = data.year + 1;

  return (
    <div
      className="relative w-[390px] h-[520px] select-none cursor-pointer group"
      onClick={onRestart}
      role="button"
      tabIndex={0}
      aria-label="Return to front cover"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onRestart?.();
        }
      }}
    >
      {/* Peeking tabs behind left edge */}
      <div className="absolute -top-7 left-[188px] w-[112px] h-[48px] rounded-t-[6px] bg-[#f4f1ea] shadow-md z-0 pointer-events-none" />
      <div className="absolute top-[168px] -left-4 w-[32px] h-[94px] rounded-l-[14px] bg-[#faf7f0] shadow-md -rotate-[4deg] z-0 pointer-events-none" />
      <div className="absolute bottom-[56px] -left-6 w-[44px] h-[74px] rounded-l-[8px] bg-[#e5e2db] shadow-md -rotate-[6deg] z-0 pointer-events-none" />

      <div className="relative z-10 w-full h-full rounded-l-[18px] rounded-r-[6px] leather-cover-cobalt overflow-hidden flex flex-col items-center justify-between px-8 py-8">
        {/* Spine groove on right for back cover */}
        <div className="absolute top-0 bottom-0 right-[22px] w-[10px] leather-spine-right pointer-events-none" />

        {/* Subtle ambient foil sheen sweep */}
        <div className="leather-foil-sheen pointer-events-none absolute inset-y-0 w-[110px] z-10" />

        <div className="h-4" />

        {/* Quiet Blind-Debossed Sadhya Emblem */}
        <div className="relative z-10 pr-5 my-auto flex flex-col items-center justify-center">
          <div className="w-[104px] h-[96px] opacity-85">
            <SadhyaDotMatrixEmblem variant="debossed" />
          </div>
        </div>

        {/* Minimalist Best Wishes Foil Line */}
        <div className="relative z-10 text-center pr-5 pb-1 space-y-1.5">
          <div className="passport-font-serif italic text-[15px] text-white/80">
            Best wishes for {nextYear}, {data.identity.firstName}.
          </div>
          <div className="passport-font-mono text-[8px] font-medium tracking-[0.2em] text-white/65 uppercase">
            SADHYA STUDY PASSPORT
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Spread Wrapper with Cobalt Shell & Center Gutter ─────────────────────── */
function SpreadShell({
  children,
  extraRight,
  floatingOverlay,
}: {
  children: React.ReactNode;
  extraRight?: React.ReactNode;
  floatingOverlay?: React.ReactNode;
}) {
  return (
    <div className="relative flex items-center select-none">
      {/* Subtle top postcard peeking above top of open spreads */}
      <div className="absolute -top-6 left-[446px] w-[116px] h-[40px] rounded-t-[6px] bg-gradient-to-b from-[#a7cce0] via-[#e2f0ed] to-[#f4efe5] shadow-md -rotate-[1.5deg] px-2.5 pt-1 z-0 pointer-events-none">
        <div className="passport-font-serif italic text-[12px] text-[#173342] leading-none">
          Greetings from
        </div>
      </div>

      {/* Subtle cream bookmark tab peeking from bottom-left */}
      <div className="absolute bottom-[36px] -left-4 w-[24px] h-[92px] rounded-l-[10px] bg-[#ebe8e1] shadow-md -rotate-[4deg] z-0 pointer-events-none" />

      <div className="relative z-10 w-[780px] h-[520px] rounded-[16px] p-[5px] passport-book-shell">
        <div className="relative w-full h-full rounded-[12px] overflow-hidden grid grid-cols-2">
          {children}
          <CenterBindingStitches />
        </div>
        {floatingOverlay}
      </div>

      {extraRight}
    </div>
  );
}

/* ── SPREAD 01 — YOUR YEAR, STAMPED ───────────────────────────────────────── */
export function Spread01YourYear({ data }: { data: StudentPassportData }) {
  const nameUpper = data.identity.displayName.toUpperCase();
  const nameFontSize = nameUpper.length > 18 ? 'text-[30px]' : nameUpper.length > 13 ? 'text-[38px]' : 'text-[42px]';

  return (
    <SpreadShell
      floatingOverlay={
        <HelloNameSticker
          firstName={data.identity.firstName}
          subtitle={`${data.identity.targetExam.toUpperCase().slice(0, 14)} · CLASS OF ${data.year}`}
          className="absolute -bottom-5 -right-8 -rotate-[11deg] scale-[0.94] z-30 pointer-events-none"
        />
      }
    >
      {/* Left Page: Portrait + Quick Stats + Display Name + MRZ */}
      <div className="relative passport-paper-cream passport-gutter-left px-7 py-6 flex flex-col justify-between overflow-hidden">
        <SpreadPageTag num="01" label="YOUR YEAR" />

        <div className="flex items-start gap-5 mt-3">
          <HalftonePortrait
            photoURL={data.identity.photoURL}
            initials={data.identity.initials}
            className="w-[152px] h-[184px] shrink-0"
          />

          <div className="pt-1 space-y-4 min-w-0">
            <div>
              <div className="passport-font-mono text-[8px] font-semibold tracking-[0.12em] text-[#55544e] uppercase">
                DAYS ACTIVE
              </div>
              <div className="passport-font-display text-[36px] leading-none text-[#3a57db] mt-1 tabular-nums">
                {data.yearActivity.activeDays}
              </div>
            </div>

            <div>
              <div className="passport-font-mono text-[8px] font-semibold tracking-[0.12em] text-[#55544e] uppercase">
                MILESTONES
              </div>
              <div className="passport-font-display text-[32px] leading-none text-[#1c1c1e] mt-1 tabular-nums">
                {data.creations.totalMilestones}
              </div>
            </div>

            <div className="pt-1">
              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-[#1e1f24] text-[#c8e558] passport-font-mono text-[7px] font-semibold tracking-[0.1em] uppercase max-w-[130px] truncate">
                {data.identity.targetExam}
              </div>
              {data.identity.joinedMonthLabel && (
                <div className="passport-font-mono text-[6.5px] tracking-[0.08em] text-[#6d6a62] uppercase mt-1.5">
                  SINCE {data.identity.joinedMonthLabel}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bold Cobalt Name with Coral Offset Shadow */}
        <div className="relative mt-2 mb-1">
          <div
            className={cn(
              'passport-font-display leading-[0.94] uppercase tracking-[0.01em] truncate',
              nameFontSize,
            )}
            style={{
              color: '#3a57db',
              textShadow: '2.5px 2.5px 0px #f06e6b',
            }}
            title={nameUpper}
          >
            {nameUpper}
          </div>
        </div>

        {/* Authentic 2-Line Passport MRZ Strip */}
        <div className="rounded-[4px] bg-[#e6e1d5]/90 border border-[#cec7b8] px-3 py-2.5 passport-font-mono text-[9.5px] leading-[1.6] tracking-[0.09em] text-[#3f3c35] overflow-hidden">
          <div className="truncate">{data.identity.mrzLine1}</div>
          <div className="truncate">{data.identity.mrzLine2}</div>
        </div>
      </div>

      {/* Right Page: YOUR YEAR, STAMPED + 12 Circular Month Stamps */}
      <div className="relative passport-paper-cream passport-gutter-right px-7 py-6 flex flex-col overflow-hidden">
        <VerticalEdgeWatermark />

        <h2 className="passport-font-display text-[36px] leading-[0.96] text-[#1c1c1e] uppercase mt-6 tracking-[0.01em]">
          YOUR YEAR, STAMPED
        </h2>
        <p className="passport-font-serif text-[16px] leading-[1.28] text-[#2f2e2a] mt-2.5 max-w-[290px]">
          {data.yearActivity.narrative}
        </p>

        {/* 3x4 Monthly Stamp Grid */}
        <div className="grid grid-cols-4 gap-x-2 gap-y-4 mt-7 pr-3">
          {data.yearActivity.months.map((m, idx) => {
            const rot = [-7, 4, -5, 6, -4, -3, 5, -6, 3, -5, 4, -3][idx];
            const delay = `${(idx * 0.045 + 0.08).toFixed(2)}s`;
            if (m.status === 'peak') {
              return (
                <div key={m.label} className="relative flex items-center justify-center">
                  {/* Hand-drawn coral/red circle self-draws around peak month */}
                  <svg
                    viewBox="0 0 84 84"
                    className="absolute -inset-2 w-[calc(100%+16px)] h-[calc(100%+16px)] pointer-events-none"
                    aria-hidden="true"
                  >
                    <path
                      className="anim-draw-circle"
                      d="M44 7C65 6 79 21 78 43C77 65 61 78 39 77C18 76 6 61 7 40C8 19 24 8 47 9"
                      fill="none"
                      stroke="#df5250"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div
                    className="anim-stamp w-[64px] h-[64px] rounded-full bg-[#3d57db] text-white flex flex-col items-center justify-center shadow-[0_3px_10px_rgba(58,87,219,0.34)]"
                    style={{ '--stamp-rot': `${rot}deg`, animationDelay: delay } as React.CSSProperties}
                  >
                    <span className="passport-font-display text-[17px] leading-none tracking-[0.04em]">
                      {m.label}
                    </span>
                    <span className="passport-font-mono text-[6.5px] font-semibold tracking-[0.06em] mt-1 opacity-90">
                      {m.activeDays} {m.activeDays === 1 ? 'DAY' : 'DAYS'}
                    </span>
                  </div>
                </div>
              );
            }

            if (m.status === 'active') {
              return (
                <div key={m.label} className="flex items-center justify-center">
                  <div
                    className="anim-stamp w-[62px] h-[62px] rounded-full border-[2px] border-[#3d57db]/75 text-[#3d57db] flex flex-col items-center justify-center"
                    style={{ '--stamp-rot': `${rot}deg`, animationDelay: delay } as React.CSSProperties}
                  >
                    <span className="passport-font-display text-[15px] leading-none tracking-[0.04em]">
                      {m.label}
                    </span>
                    <span className="passport-font-mono text-[6px] font-semibold tracking-[0.04em] mt-1">
                      {m.activeDays} {m.activeDays === 1 ? 'DAY' : 'DAYS'}
                    </span>
                  </div>
                </div>
              );
            }

            return (
              <div key={m.label} className="flex items-center justify-center">
                <div
                  className="anim-rise w-[60px] h-[60px] rounded-full border border-dashed border-[#bbb5a7] text-[#8f8a7d] flex flex-col items-center justify-center"
                  style={{ animationDelay: delay }}
                >
                  <span className="passport-font-display text-[13px] leading-none tracking-[0.04em] opacity-75">
                    {m.label}
                  </span>
                  <span className="passport-font-mono text-[5.5px] uppercase tracking-[0.05em] mt-1 opacity-65 text-center leading-tight px-1">
                    {m.status === 'not_started' ? 'NOT STARTED' : 'OFF'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

      </div>
    </SpreadShell>
  );
}

/* ── SPREAD 02 — WHAT YOU BUILT (Coral Full-Bleed + Right Heatmap Slip) ───── */
export function Spread02WhatYouBuilt({
  data,
  onOpenRoute,
}: {
  data: StudentPassportData;
  onOpenRoute?: (href: string) => void;
}) {
  const monthRows = useMemo(
    () => monthDayTicksForYear(data.year, data.yearActivity.dailyHeatmap),
    [data.year, data.yearActivity.dailyHeatmap],
  );

  const featured = data.creations.featuredItems.slice(0, 3);

  const accentCardBg: Record<PassportFeaturedItem['accent'], string> = {
    mint: 'bg-gradient-to-br from-[#bfe0cd] to-[#8cc4aa]',
    lavender: 'bg-gradient-to-br from-[#c9c3e5] to-[#a79dd4]',
    sky: 'bg-gradient-to-br from-[#c0dcf2] to-[#8ebce3]',
    amber: 'bg-gradient-to-br from-[#f2dfb0] to-[#e4bd6d]',
    rose: 'bg-gradient-to-br from-[#f2c4c1] to-[#e29793]',
  };

  return (
    <SpreadShell
      extraRight={
        /* Pull-out Cream Yearly Barcode Heatmap Slip slides out smoothly */
        <div className="anim-slide-slip relative -ml-1 w-[166px] h-[510px] rounded-[14px] passport-paper-cream shadow-[0_24px_48px_-14px_rgba(4,24,15,0.62)] border border-white/50 p-4 flex flex-col justify-between z-20">
          <div className="passport-font-mono text-[9.5px] font-bold tracking-[0.06em] text-[#222226]">
            {data.year}
          </div>

          <div className="space-y-[11px] my-auto py-3">
            {monthRows.map((row) => (
              <div key={row.label} className="flex items-center gap-2">
                <span className="passport-font-mono text-[7px] font-semibold tracking-[0.06em] text-[#4e4b44] w-6 shrink-0">
                  {row.label}
                </span>
                <div className="flex-1 flex items-center gap-[1px] h-[14px]">
                  {row.days.map((lvl, idx) => (
                    <span
                      key={idx}
                      className="flex-1 h-full rounded-[0.5px]"
                      style={{
                        backgroundColor:
                          lvl === 0
                            ? 'rgba(0,0,0,0.04)'
                            : lvl === 1
                              ? 'rgba(30,29,26,0.22)'
                              : lvl === 2
                                ? 'rgba(30,29,26,0.45)'
                                : lvl === 3
                                  ? 'rgba(30,29,26,0.72)'
                                  : '#1b1a18',
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[#d8d3c8] passport-font-mono text-[6.5px] text-[#5c584e] tracking-[0.08em]">
            <div className="flex items-center gap-1">
              <span>LESS</span>
              <span className="inline-flex gap-[1.5px]">
                {[0.08, 0.25, 0.5, 0.78, 1].map((op, i) => (
                  <span
                    key={i}
                    className="w-[5px] h-[7px] inline-block"
                    style={{ backgroundColor: `rgba(26,25,22,${op})` }}
                  />
                ))}
              </span>
              <span>MORE</span>
            </div>
            <span className="font-semibold text-[#1f1e1c]">{data.yearActivity.activeDays}D</span>
          </div>
        </div>
      }
    >
      {/* Left Coral Page: Giant Milestone Count */}
      <div className="relative passport-paper-coral passport-gutter-left px-7 py-6 flex flex-col justify-between overflow-hidden">
        <SpreadPageTag num="02" label="WHAT YOU CREATED" />

        <div className="my-auto pl-2">
          <div className="passport-font-display text-[176px] leading-[0.82] text-[#1c1b18] tabular-nums tracking-[-0.03em]">
            {data.creations.totalMilestones}
          </div>
          <div className="passport-font-serif text-[32px] leading-tight text-[#1e1d1a] mt-2">
            {data.creations.heroLabel}
          </div>
        </div>

        {/* Crisp breakdown chips */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 pt-3 border-t border-black/15 passport-font-mono text-[8.5px] font-semibold uppercase tracking-[0.08em] text-[#271b1a]/85">
          <span>{data.creations.notebooksCount} Notebooks</span>
          <span>{data.creations.quizzesCompleted} Quizzes</span>
          <span>{data.creations.podcastsCount} Podcasts</span>
          <span>{data.creations.doubtsSaved} Doubts Saved</span>
        </div>
      </div>

      {/* Right Coral Page: Floating Polaroid Workspace Cards */}
      <div className="relative passport-paper-coral passport-gutter-right px-6 py-6 flex flex-col justify-center overflow-hidden">
        <VerticalEdgeWatermark />

        {featured.length === 0 ? (
          <div className="mx-auto text-center max-w-[230px] bg-[#faf7f2] rounded-[6px] p-5 shadow-lg -rotate-[2deg]">
            <div className="passport-font-display text-[18px] text-[#1d1c1a] uppercase">
              Blank Page Waiting
            </div>
            <p className="passport-font-serif text-[14px] text-[#4c4841] mt-1.5 leading-snug">
              Create your first notebook, quiz, or AI podcast to pin it inside your passport.
            </p>
          </div>
        ) : (
          <div className="relative w-full h-[350px]">
            {featured.map((item, idx) => {
              const positions = [
                'top-[22px] left-[8px] w-[166px] -rotate-[4deg]',
                'top-[52px] right-[8px] w-[158px] rotate-[3.5deg]',
                'bottom-[28px] left-[54px] w-[198px] -rotate-[1.5deg]',
              ];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => !data.isDemo && onOpenRoute?.(item.href)}
                  className={cn(
                    'absolute text-left bg-[#f8f6f0] p-[6px] pb-2 rounded-[3px] shadow-[0_14px_28px_-10px_rgba(32,12,12,0.42)] transition-transform duration-200 hover:scale-[1.04] hover:z-30 focus:outline-none',
                    !data.isDemo && 'cursor-pointer',
                    positions[idx] || positions[0],
                  )}
                >
                  {/* Mini window chrome */}
                  <div className={cn('h-[86px] rounded-[2px] relative flex flex-col items-center justify-center p-2', accentCardBg[item.accent])}>
                    <div className="absolute top-1.5 left-1.5 flex gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#e05f5b]/80" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#e8b946]/80" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#52a876]/80" />
                    </div>
                    <span className="passport-font-display text-[32px] leading-none text-[#1f1e1b] tracking-[0.02em]">
                      {item.initials}
                    </span>
                    {item.score != null && (
                      <span className="mt-1 px-1.5 py-0.5 rounded-full bg-[#1c1b18]/85 text-[#c8e558] passport-font-mono text-[6.5px] font-bold">
                        {item.score}%
                      </span>
                    )}
                  </div>
                  <div className="pt-1.5 flex items-center justify-between gap-1 px-0.5">
                    <div className="min-w-0">
                      <div className="passport-font-serif text-[13px] leading-tight text-[#1e1d1a] truncate">
                        {item.title}
                      </div>
                      <div className="passport-font-mono text-[6.5px] text-[#6d6960] uppercase tracking-[0.05em] truncate">
                        {item.subtitle}
                      </div>
                    </div>
                    <ArrowUpRight className="w-3 h-3 text-[#3a57db] shrink-0" />
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="passport-font-script text-[16px] font-bold text-[#1f1d1a] text-right pr-2 mt-2 rotate-[-2deg]">
          {data.isDemo ? 'sample highlights ↗' : 'click one to open it ↗'}
        </div>
      </div>
    </SpreadShell>
  );
}

/* ── SPREAD 03 — HOW YOU STUDIED (Cream + Racing Bib + Top Conversation + Track) ─ */
export function Spread03HowYouStudied({
  data,
  onOpenRoute,
}: {
  data: StudentPassportData;
  onOpenRoute?: (href: string) => void;
}) {
  const { studyEffort } = data;
  const pct =
    studyEffort.finishLineMiles > 0
      ? Math.min(96, Math.max(studyEffort.totalActions > 0 ? 10 : 0, (studyEffort.distanceMiles / studyEffort.finishLineMiles) * 100))
      : 0;
  const topChat = studyEffort.topConversation;

  return (
    <SpreadShell>
      {/* Left Cream Page */}
      <div className="relative passport-paper-cream passport-gutter-left px-8 py-6 flex flex-col justify-between overflow-hidden">
        <SpreadPageTag num="03" label="HOW YOU STUDIED" />

        <div className="space-y-5 my-auto pb-14">
          <div>
            <div className="passport-font-display text-[72px] leading-[0.88] text-[#3a57db] tabular-nums">
              {studyEffort.promptsSent.toLocaleString('en-IN')}
            </div>
            <div className="passport-font-serif text-[21px] leading-tight text-[#252420] mt-1">
              doubts asked to AI tutor.
            </div>
          </div>

          <div>
            <div className="passport-font-display text-[50px] leading-[0.9] text-[#3a57db] tabular-nums">
              {studyEffort.questionsAttempted.toLocaleString('en-IN')}
            </div>
            <div className="passport-font-serif text-[17.5px] leading-snug text-[#2b2a26] mt-1 max-w-[235px]">
              {studyEffort.averageAccuracy != null
                ? `questions solved, at ${studyEffort.averageAccuracy}% average accuracy.`
                : 'questions solved across practice quizzes.'}
            </div>
          </div>
        </div>

        {/* Bottom spacer for mint banner */}
        <div className="h-[58px]" />
      </div>

      {/* Right Cream Page: Tilted Marathon Runner Bib + Most Active Conversation */}
      <div className="relative passport-paper-cream passport-gutter-right px-7 py-6 flex flex-col items-center justify-center gap-4 overflow-hidden">
        <VerticalEdgeWatermark />

        <div className="w-[258px] rounded-[8px] marathon-bib overflow-hidden -mt-10 border border-black/[0.06] anim-stamp" style={{ '--stamp-rot': '2.2deg', animationDelay: '0.12s' } as React.CSSProperties}>
          <div className="bg-[#78d2aa] px-4 py-1.5 text-center">
            <div className="passport-font-mono text-[8px] font-bold tracking-[0.14em] text-[#113125] uppercase">
              SADHYA PREP MARATHON · {data.year}
            </div>
          </div>

          <div className="px-4 py-5 text-center relative">
            <span className="absolute top-2 left-3 w-2 h-2 rounded-full bg-[#e0dbd0] shadow-inner" />
            <span className="absolute top-2 right-3 w-2 h-2 rounded-full bg-[#e0dbd0] shadow-inner" />

            <div className="passport-font-display text-[60px] leading-[0.9] text-[#18181b] tabular-nums tracking-[-0.02em]">
              {studyEffort.totalActions.toLocaleString('en-IN')}
            </div>
            <div className="passport-font-mono text-[7.5px] font-semibold tracking-[0.18em] text-[#52504a] uppercase mt-1.5">
              {studyEffort.totalActionsLabel}
            </div>
          </div>

          <div className="border-t border-dashed border-[#c7c2b6] px-4 py-2 bg-[#f4f5fa] text-center">
            <div className="passport-font-mono text-[8.5px] font-bold tracking-[0.14em] text-[#3a57db] uppercase">
              {studyEffort.aiSessionsCount} SESSIONS · {studyEffort.mockTestsCount} MOCKS
            </div>
          </div>
        </div>

        {/* Most Active Conversation Ticket */}
        {topChat && (
          <button
            type="button"
            onClick={() => !data.isDemo && onOpenRoute?.(topChat.href)}
            className={cn(
              'w-[266px] text-left rounded-[6px] bg-[#1e1f24] text-[#f4f1ea] px-3.5 py-2.5 shadow-[0_12px_22px_-10px_rgba(15,23,42,0.42)] -rotate-[1.2deg] border border-white/10 group',
              !data.isDemo && 'cursor-pointer hover:scale-[1.02] transition-transform',
            )}
          >
            <div className="flex items-center justify-between gap-2 passport-font-mono text-[6px] font-bold tracking-[0.14em] text-[#c8e558] uppercase">
              <span className="inline-flex items-center gap-1">
                <MessageSquare className="w-2.5 h-2.5" /> MOST ACTIVE CHAT
              </span>
              <span>{topChat.messageCount} MSGS</span>
            </div>
            <div className="passport-font-serif text-[15px] leading-tight text-white truncate mt-1">
              {topChat.title}
            </div>
            <div className="flex items-center justify-between passport-font-mono text-[6px] text-white/60 uppercase tracking-[0.08em] mt-1">
              <span>{topChat.dateLabel}{topChat.selectedModel ? ` · ${topChat.selectedModel.split('/').pop()}` : ''}</span>
              {!data.isDemo && <ArrowUpRight className="w-3 h-3 text-[#c8e558]" />}
            </div>
          </button>
        )}

        <div className="h-[58px]" />
      </div>

      {/* Spanning Mint Footstep Marathon Progress Track */}
      <div className="pointer-events-none absolute bottom-[34px] left-[28px] right-[28px] z-20">
        <div className="relative flex items-center justify-end mb-1.5 pr-1">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#1e1e22] text-white passport-font-mono text-[7.5px] font-bold tracking-[0.06em]">
            {studyEffort.distanceMiles.toFixed(1)} MI
          </span>
          <Flag className="w-4 h-4 text-[#1e1e22] ml-1.5" />
        </div>

        <div className="relative h-[42px] rounded-full bg-[#cde7db]/75 border border-dashed border-[#57aa86]/70 overflow-hidden flex items-center">
          <div
            className="anim-bar-x h-full rounded-l-full bg-[#78d2aa]"
            style={{ width: `${pct}%`, animationDelay: '0.2s' }}
          />
          <div className="absolute inset-0 px-4 flex items-center justify-between gap-3 text-[#143024] passport-font-serif text-[13px]">
            <span className="shrink-0">If each action is a footstep…</span>
            <span className="font-medium text-right whitespace-nowrap">{studyEffort.distanceCopy}</span>
          </div>
        </div>

        <div className="flex items-center justify-between px-2 mt-1.5 passport-font-mono text-[7px] font-semibold tracking-[0.1em] text-[#4c4b45] uppercase">
          <span>0 MI</span>
          <span>{(studyEffort.finishLineMiles * 0.25).toFixed(1)} MI</span>
          <span>{(studyEffort.finishLineMiles * 0.75).toFixed(1)} MI</span>
          <span>{studyEffort.finishLineLabel}</span>
        </div>
      </div>
    </SpreadShell>
  );
}

/* ── SPREAD 04 — WHAT IT TOOK (Mustard Yellow + Stamps + Vinyl Sticker) ──── */
export function Spread04WhatItTook({ data }: { data: StudentPassportData }) {
  const { knowledge } = data;
  const tokensShort = formatCompactNumber(knowledge.totalTokens);
  const secondaryShort =
    knowledge.completionTokens > 0
      ? formatCompactNumber(knowledge.completionTokens)
      : data.studyEffort.averageAccuracy != null
        ? `${data.studyEffort.averageAccuracy}%`
        : '—';

  const secondaryLabel =
    knowledge.completionTokens > 0
      ? knowledge.tokenSource === 'estimated'
        ? 'tokens estimated from AI tutor replies.'
        : 'output tokens crafting clear explanations.'
      : 'average accuracy across completed tests.';

  const iconForMilestone = (id: string) => {
    if (id.includes('chat')) return 'chat' as const;
    if (id.includes('quiz')) return 'quiz' as const;
    if (id.includes('notebook')) return 'book' as const;
    if (id.includes('podcast')) return 'mic' as const;
    if (id.includes('doubt')) return 'scan' as const;
    return 'spark' as const;
  };

  return (
    <SpreadShell
      floatingOverlay={
        <DieCutBookSticker
          book={knowledge.bookEquivalent}
          tokensShort={tokensShort}
          className="absolute right-[-56px] top-[52%] -translate-y-1/2 rotate-[9deg] z-30 pointer-events-none"
        />
      }
    >
      {/* Left Mustard Yellow Page */}
      <div className="relative passport-paper-mustard passport-gutter-left px-7 py-6 flex flex-col justify-between overflow-hidden">
        <SpreadPageTag num="05" label="WHAT IT TOOK" />

        <div className="my-auto py-2">
          <div className="passport-font-display text-[96px] leading-[0.88] text-[#1c1b18] tabular-nums tracking-[-0.02em]">
            {tokensShort}
          </div>
          <p className="passport-font-serif text-[19px] leading-[1.2] text-[#22201a] mt-3 max-w-[270px]">
            {knowledge.totalTokens > 0
              ? `tokens studied, enough to fill ${knowledge.bookEquivalent.copies} copies of ${knowledge.bookEquivalent.title}.`
              : `No AI token logs recorded yet for ${data.year}. Start a chat to fill your first book!`}
          </p>
          {knowledge.tokenSource === 'estimated' && (
            <div className="mt-2 inline-flex px-2 py-0.5 rounded-[3px] bg-black/10 passport-font-mono text-[6.5px] font-semibold uppercase tracking-[0.1em] text-[#262214]">
              ESTIMATED FROM SAVED CHAT TEXT
            </div>
          )}

          <div className="mt-4">
            <BookSpineRow copies={knowledge.bookEquivalent.copies} />
          </div>
        </div>

        {/* Bottom Divider + Secondary Stat */}
        <div className="pt-3 pb-1 border-t border-[#1e1d19]/30 flex items-center gap-3.5">
          <span className="passport-font-display text-[34px] leading-none text-[#1c1b18] tabular-nums shrink-0">
            {secondaryShort}
          </span>
          <span className="passport-font-serif text-[13.5px] leading-tight text-[#2a271f]">
            {secondaryLabel}
          </span>
        </div>
      </div>

      {/* Right Cream Page: Postage Stamp Timeline */}
      <div className="relative passport-paper-cream passport-gutter-right px-7 py-6 flex flex-col overflow-hidden">
        <VerticalEdgeWatermark />

        <h3 className="passport-font-serif text-[25px] leading-[1.08] text-[#1c1c1e] mt-4">
          Skills &amp; tools you picked up.
        </h3>
        <div className="passport-font-mono text-[7px] font-semibold tracking-[0.16em] text-[#6d6a62] uppercase mt-1">
          AND WHEN YOU FIRST TRIED EACH ONE
        </div>

        {/* Month axis J..D */}
        <div className="grid grid-cols-12 text-center border-b border-[#d4cfc3] pb-1 mt-4 passport-font-mono text-[7px] font-bold text-[#625f58]">
          {['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'].map((ch, idx) => (
            <span key={idx}>{ch}</span>
          ))}
        </div>

        {/* Timeline stamp rows */}
        <div className="relative flex-1 flex flex-col justify-evenly py-2 pr-4">
          {knowledge.milestones.length === 0 ? (
            <div className="passport-font-serif text-[15px] text-[#6d6a62] italic text-center py-8">
              Try AI Chat, Mock Tests, Notebooks, or Podcasts to unlock your first postage stamps.
            </div>
          ) : (
            knowledge.milestones.slice(0, 4).map((m, idx) => {
              const startPct = Math.min(68, Math.max(0, (m.firstMonth / 11) * 72));
              return (
                <div key={m.id} className="relative flex items-center h-[74px]">
                  {/* Mustard timeline bar extending rightward to year-end */}
                  <div
                    className="anim-bar-x absolute right-0 h-[12px] rounded-full bg-[#f1cb4d]/85"
                    style={{ left: `${startPct + 12}%`, animationDelay: `${(idx * 0.1 + 0.18).toFixed(2)}s` }}
                  />
                  <div
                    className="anim-stamp relative z-10 transition-transform hover:scale-105"
                    style={{
                      marginLeft: `${startPct}%`,
                      '--stamp-rot': `${idx % 2 === 0 ? -3 : 2.5}deg`,
                      animationDelay: `${(idx * 0.1 + 0.08).toFixed(2)}s`,
                    } as React.CSSProperties}
                  >
                    <PostageStamp
                      label={m.shortLabel}
                      dateLabel={m.firstDateLabel}
                      color={m.color}
                      icon={iconForMilestone(m.id)}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </SpreadShell>
  );
}

/* ── SPREAD 05 — YOUR RHYTHM (Cobalt Blue + Radial Clock + Streak + Postcard) ── */
export function Spread05YourRhythm({ data }: { data: StudentPassportData }) {
  const { rhythm } = data;
  const maxHour = Math.max(1, ...rhythm.hourlyCounts);
  const maxWeek = Math.max(1, ...rhythm.weekdayCounts);
  const dayLabels = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

  return (
    <SpreadShell
      floatingOverlay={
        <VintagePostcardSticker
          title={rhythm.postcardTitle}
          windowLabel={rhythm.peakWindowLabel}
          className="absolute top-[16px] right-[-26px] -rotate-[4.5deg] z-30 pointer-events-none"
        />
      }
    >
      {/* Left Cobalt Blue Page: 24-Hour Radial Sunburst Clock */}
      <div className="relative passport-paper-cobalt passport-gutter-left px-7 py-6 flex flex-col justify-between overflow-hidden text-white">
        <SpreadPageTag num="07" label="YOUR RHYTHM" light />

        <div className="mt-4">
          <div className="passport-font-serif text-[21px] text-white/95 leading-none">
            You study best on
          </div>
          <div className="passport-font-serif text-[44px] leading-[0.95] text-[#f3cf50] mt-2">
            {rhythm.headline}
          </div>
        </div>

        {/* Authentic 24-Hour Radial Histogram */}
        <div className="relative mx-auto my-auto w-[250px] h-[250px] flex items-center justify-center">
          <svg viewBox="0 0 240 240" className="w-full h-full" aria-hidden="true">
            {/* Subtle inner reference ring */}
            <circle cx="120" cy="120" r="46" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1" strokeDasharray="3 3" />

            {rhythm.hourlyCounts.map((count, h) => {
              const angleDeg = (h / 24) * 360 - 90; // 0:00 at top (midnight moon)
              const angleRad = (angleDeg * Math.PI) / 180;
              const isPeak = rhythm.peakHours.includes(h);
              const barLen = rhythm.hasData ? 8 + (count / maxHour) * 58 : 10;
              const r1 = 48;
              const r2 = r1 + barLen;
              const halfSpan = ((360 / 24) * 0.34 * Math.PI) / 180;

              const p1x = 120 + Math.cos(angleRad - halfSpan) * r1;
              const p1y = 120 + Math.sin(angleRad - halfSpan) * r1;
              const p2x = 120 + Math.cos(angleRad - halfSpan) * r2;
              const p2y = 120 + Math.sin(angleRad - halfSpan) * r2;
              const p3x = 120 + Math.cos(angleRad + halfSpan) * r2;
              const p3y = 120 + Math.sin(angleRad + halfSpan) * r2;
              const p4x = 120 + Math.cos(angleRad + halfSpan) * r1;
              const p4y = 120 + Math.sin(angleRad + halfSpan) * r1;

              return (
                <path
                  key={h}
                  d={`M${p1x},${p1y} L${p2x},${p2y} L${p3x},${p3y} L${p4x},${p4y} Z`}
                  fill={isPeak ? '#f3cf50' : 'rgba(255,255,255,0.28)'}
                  opacity={isPeak ? 0.98 : count > 0 ? 0.72 : 0.25}
                />
              );
            })}
          </svg>

          {/* Horizon compass icons */}
          <Moon className="w-3.5 h-3.5 text-white/85 absolute top-1 left-1/2 -translate-x-1/2" />
          <Sun className="w-4 h-4 text-[#f3cf50] absolute bottom-1 left-1/2 -translate-x-1/2" />
          <Sunrise className="w-4 h-4 text-white/75 absolute left-1 top-1/2 -translate-y-1/2" />
          <Sunset className="w-4 h-4 text-white/75 absolute right-1 top-1/2 -translate-y-1/2" />

          {/* Center readout */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="passport-font-mono text-[7px] font-semibold tracking-[0.14em] text-white/75 uppercase">
              YOUR PEAK
            </span>
            <span className="passport-font-display text-[17px] text-[#f3cf50] tracking-[0.03em] mt-0.5 leading-none">
              {rhythm.peakWindowLabel}
            </span>
          </div>
        </div>

        <div className="passport-font-mono text-[7px] tracking-[0.12em] text-white/55 uppercase text-center">
          ALL TIMES IN IST (ASIA/KOLKATA)
        </div>
      </div>

      {/* Right Cream Page: Streak + Calendar X Tiles + Typical Week Bars */}
      <div className="relative passport-paper-cream passport-gutter-right px-7 py-6 flex flex-col justify-between overflow-hidden">
        <VerticalEdgeWatermark />

        <div className="mt-5 max-w-[200px]">
          <div className="passport-font-serif text-[22px] text-[#1f1e1b] leading-none">
            Your longest streak
          </div>
          <div className="passport-font-display text-[112px] leading-[0.84] text-[#3a57db] tabular-nums mt-2">
            {rhythm.longestStreak}
          </div>
          <div className="passport-font-serif text-[22px] text-[#1f1e1b] leading-tight mt-1">
            {rhythm.longestStreak === 1 ? 'day of focus.' : 'days in a row.'}
          </div>
        </div>

        {/* Streak mini calendar tiles with X marks */}
        <div className="mt-2">
          <div className="passport-font-mono text-[7.5px] font-semibold tracking-[0.12em] text-[#5c5951] uppercase mb-2">
            {rhythm.streakRangeLabel || 'COMPLETE 2 CONSECUTIVE DAYS TO MARK'}
          </div>
          <div className="flex items-center gap-1.5">
            {rhythm.streakCalendarDays.length > 0 ? (
              rhythm.streakCalendarDays.map((dayNum, idx) => (
                <div
                  key={`${dayNum}-${idx}`}
                  className="anim-stamp relative w-[34px] h-[34px] rounded-[2px] bg-[#e9c446] border border-[#b59427] flex items-center justify-center shadow-2xs"
                  style={{ '--stamp-rot': '0deg', animationDelay: `${(idx * 0.055 + 0.14).toFixed(2)}s` } as React.CSSProperties}
                >
                  <span className="absolute top-0.5 left-1 passport-font-mono text-[6.5px] font-bold text-[#3f3107]">
                    {dayNum}
                  </span>
                  <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
                    <path d="M5 6L19 19M19 5L5 19" stroke="#2c43ab" strokeWidth="2.4" strokeLinecap="round" />
                  </svg>
                </div>
              ))
            ) : (
              [0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="w-[34px] h-[34px] rounded-[2px] border border-dashed border-[#c7c2b6]"
                />
              ))
            )}
          </div>
        </div>

        {/* Typical Week Bar Chart */}
        <div className="pt-3">
          <div className="passport-font-mono text-[7.5px] font-semibold tracking-[0.14em] text-[#5c5951] uppercase mb-3">
            WHAT YOUR TYPICAL WEEK LOOKS LIKE
          </div>

          <div className="h-[88px] flex items-end justify-between gap-2 border-b border-[#2c2b27]/45 pb-0.5">
            {dayLabels.map((label, idx) => {
              const val = rhythm.weekdayCounts[idx] || 0;
              const isPeak = idx === rhythm.peakWeekdayIndex && rhythm.hasData;
              const hPct = val > 0 ? Math.max(10, Math.round((val / maxWeek) * 100)) : 4;
              return (
                <div key={label} className="flex-1 flex flex-col items-center justify-end h-full">
                  <div
                    className="anim-col-y w-full rounded-t-[2px]"
                    style={{
                      height: `${hPct}%`,
                      backgroundColor: isPeak ? '#3a57db' : val > 0 ? '#a9b4e5' : '#ded9cc',
                      animationDelay: `${(idx * 0.06 + 0.16).toFixed(2)}s`,
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-2 mt-1.5">
            {dayLabels.map((label, idx) => {
              const isPeak = idx === rhythm.peakWeekdayIndex && rhythm.hasData;
              return (
                <span
                  key={label}
                  className={cn(
                    'flex-1 text-center passport-font-mono text-[7px] font-semibold tracking-[0.04em]',
                    isPeak ? 'text-[#3a57db] font-bold' : 'text-[#6c6960]',
                  )}
                >
                  {label}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </SpreadShell>
  );
}

/* ── SPREAD 08 — OVERALL PROGRESS, INTERACTIONS & EXIT 2026 ───────────────── */
export function Spread06ExitYear({ data }: { data: StudentPassportData }) {
  const [goalStamped, setGoalStamped] = useState(false);
  const nextYear = data.year + 1;
  const ctaLines = data.summary.nextYearCta.split('\n');
  const progressPct =
    data.summary.readinessScore ??
    data.studyEffort.averageAccuracy ??
    data.summary.completionPercentage ??
    null;

  return (
    <SpreadShell>
      {/* Left Cream Page: Overall Progress + Per-Feature Interaction Breakdown */}
      <div className="relative passport-paper-cream passport-gutter-left px-7 py-6 flex flex-col justify-between overflow-hidden">
        <SpreadPageTag num="08" label={`PROGRESS & EXIT ${data.year}`} />

        <div className="mt-2">
          <h3 className="passport-font-serif text-[25px] leading-[1.06] text-[#1c1c1e]">
            Overall progress &amp;
            <br />
            every interaction.
          </h3>

          {/* Overall Progress Pill Meter */}
          <div className="mt-3 rounded-[6px] bg-[#ebe6da] border border-[#d4cec0] px-3 py-2">
            <div className="flex items-center justify-between gap-2 passport-font-mono text-[6.5px] font-bold tracking-[0.12em] text-[#4e4b43] uppercase">
              <span>{data.summary.progressLabel}</span>
              <span className="text-[#3a57db] tabular-nums">
                {progressPct != null ? `${progressPct}%` : `LV ${data.rhythm.level}`}
              </span>
            </div>
            <div className="h-[6px] rounded-full bg-[#d7d1c4] overflow-hidden mt-1.5">
              <div
                className="anim-bar-x h-full rounded-full bg-gradient-to-r from-[#3a57db] to-[#5cb38c]"
                style={{
                  width: `${progressPct != null ? Math.max(8, Math.min(100, progressPct)) : 14}%`,
                  animationDelay: '0.16s',
                }}
              />
            </div>
          </div>

          {/* Stacked Interaction Distribution Bar */}
          {data.summary.interactions.length > 0 && (
            <div className="mt-3">
              <div className="flex items-center justify-between passport-font-mono text-[6.5px] font-bold tracking-[0.12em] text-[#5e5b52] uppercase mb-1.5">
                <span>INTERACTION BREAKDOWN</span>
                <span>{data.summary.totalInteractions.toLocaleString('en-IN')} TOTAL</span>
              </div>

              <div className="anim-bar-x h-[10px] rounded-full overflow-hidden flex gap-[1.5px] bg-[#e2ddd0]" style={{ animationDelay: '0.24s' }}>
                {data.summary.interactions.map((slice) => (
                  <div
                    key={slice.id}
                    style={{ width: `${Math.max(4, slice.sharePercent)}%`, backgroundColor: slice.color }}
                    title={`${slice.label}: ${slice.count} (${slice.sharePercent}%)`}
                  />
                ))}
              </div>

              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 mt-2.5">
                {data.summary.interactions.slice(0, 6).map((slice) => (
                  <div key={slice.id} className="flex items-center justify-between gap-1 text-[9px] leading-none">
                    <span className="inline-flex items-center gap-1.5 min-w-0 text-[#2b2a26]">
                      <span className="w-2 h-2 rounded-[2px] shrink-0" style={{ backgroundColor: slice.color }} />
                      <span className="truncate passport-font-sans font-medium">{slice.label}</span>
                    </span>
                    <span className="passport-font-mono text-[7.5px] font-bold text-[#1c1b18] tabular-nums shrink-0">
                      {slice.count.toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Toolkit Stamps + Wavy Postmark */}
        <div className="relative rounded-[6px] bg-[#ebe6da] border border-[#d6d0c1] px-3 py-2 overflow-hidden">
          <div className="flex items-center justify-between mb-1.5">
            <span className="passport-font-mono text-[6px] font-bold tracking-[0.16em] text-[#555249] uppercase">
              SADHYA MODES USED
            </span>
            <span className="inline-flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#3a57db]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#f26c69]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#f1cb4d]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#78d2aa]" />
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1 relative z-10">
            {(data.summary.toolsUsed.length > 0
              ? data.summary.toolsUsed
              : [{ id: 'ready', label: 'PASSPORT ISSUED', count: 1, color: '#3a57db' }]
            )
              .slice(0, 6)
              .map((tool) => (
                <div
                  key={tool.id}
                  className="px-1.5 py-0.5 rounded-[2px] border border-dashed border-white/75 text-white passport-font-display text-[7px] tracking-[0.06em]"
                  style={{ backgroundColor: tool.color }}
                >
                  {tool.label}
                </div>
              ))}
          </div>

          <svg
            viewBox="0 0 180 42"
            className="pointer-events-none absolute -right-3 bottom-0 w-[110px] h-[30px] opacity-30"
            aria-hidden="true"
          >
            {[8, 16, 24, 32].map((y) => (
              <path
                key={y}
                d={`M0 ${y} Q15 ${y - 5} 30 ${y} T60 ${y} T90 ${y} T120 ${y} T150 ${y} T180 ${y}`}
                fill="none"
                stroke="#1d1c1a"
                strokeWidth="1.2"
              />
            ))}
          </svg>
        </div>
      </div>

      {/* Right Cream Page: Next Year Headline + Exit Stamp + Embossed Gold Seal */}
      <div className="relative passport-paper-cream passport-gutter-right px-8 py-6 flex flex-col justify-between overflow-hidden">
        <VerticalEdgeWatermark />

        <div className="mt-7">
          <h2 className="passport-font-display text-[54px] leading-[0.9] text-[#da4f57] uppercase tracking-[0.01em]">
            {ctaLines.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </h2>

          <div className="h-[1px] bg-[#c7c1b4] mt-5 mb-4" />

          <div className="space-y-1.5 passport-font-serif text-[15.5px] text-[#3a3832] leading-snug">
            {data.summary.targetGoalNote && <div>{data.summary.targetGoalNote}</div>}
            {data.summary.topStrength && (
              <div>
                Strongest area: <span className="text-[#1f3b8c] font-semibold">{data.summary.topStrength}</span>
              </div>
            )}
            {data.summary.nextFocus && (
              <div>
                Focus next: <span className="text-[#a83834] font-semibold">{data.summary.nextFocus}</span>
              </div>
            )}
            <div>
              XP Rank:{' '}
              <span className="font-semibold text-[#1e1d1a]">
                {data.rhythm.rank} · Lv {data.rhythm.level}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              passportAudio.playInkStamp();
              setGoalStamped(true);
            }}
            className={cn(
              'mt-5 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full passport-font-mono text-[8.5px] font-bold uppercase tracking-[0.12em] transition-all cursor-pointer border active:scale-95',
              goalStamped
                ? 'bg-[#1c1b18] text-[#c8e558] border-[#1c1b18]'
                : 'bg-transparent text-[#242320] border-[#242320]/30 hover:bg-[#1c1b18] hover:text-[#f3efe6]',
            )}
          >
            {goalStamped ? (
              <>
                <Check className="w-3 h-3" /> {nextYear} GOAL STAMPED
              </>
            ) : (
              <>STAMP {nextYear} PLEDGE</>
            )}
          </button>
        </div>

        {/* Bottom Stamps Row */}
        <div className="flex items-end justify-between gap-4 pb-3 pr-3">
          <ExitInkStamp
            year={data.year}
            stamped={goalStamped}
            className={cn(goalStamped && 'rotate-[-2deg] scale-105 opacity-100')}
          />

          <div className="relative">
            <GoldRenewalSeal
              nextYear={nextYear}
              className={cn(
                'gold-seal-glint transition-transform duration-300',
                goalStamped && 'scale-110 rotate-[8deg]',
              )}
            />
            {goalStamped && (
              <span className="passport-font-script text-[13px] text-[#3a57db] font-bold absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap">
                locked in ✓
              </span>
            )}
          </div>
        </div>
      </div>
    </SpreadShell>
  );
}
