'use client';

import { useState, type CSSProperties, type InputHTMLAttributes, type ReactNode } from 'react';
import Image from 'next/image';

import { SPONSORS } from '@/content/site';
import type { ResumeSponsor } from '@lib/resume-bank/config';

import { Swap } from './Swap';

const EASE = 'ease-[cubic-bezier(.2,.7,.2,1)]';
const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

export const logoFor = (sponsorName: string) => SPONSORS.find((logo) => logo.name === sponsorName);

/**
 * A sponsor's white logo, or its name when the site has no logo for it. Each logo keeps the
 * height the site tuned for it, times a scale. Pass `scale`, or set `--logo-scale` in CSS
 * when the size should change with the screen.
 */
export function SponsorLogo({
  sponsor,
  className = '',
  scale,
}: {
  sponsor: ResumeSponsor;
  className?: string;
  scale?: number;
}) {
  const logo = logoFor(sponsor.name);
  if (!logo) return <span className={`font-bold text-cream ${className}`}>{sponsor.name}</span>;
  return (
    <Image
      src={logo.src}
      alt={sponsor.name}
      sizes="360px"
      style={
        {
          '--logo-h': `${logo.height}px`,
          ...(scale ? { '--logo-scale': scale } : {}),
          height: 'calc(var(--logo-h) * var(--logo-scale, 1))',
        } as CSSProperties
      }
      className={`w-auto object-contain object-left ${logo.alreadyWhite ? '' : 'logo-white'} ${className}`}
    />
  );
}

function Tick({ on, pressed }: { on: boolean; pressed: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`grid h-[30px] w-[30px] flex-none place-items-center rounded-full transition-[background-color,box-shadow] duration-300 ${EASE} ${
        on
          ? `bg-accent shadow-[inset_0_0_0_1.5px_#FFB090] ${pressed ? 'rb-press' : ''}`
          : 'shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.16)]'
      }`}
    >
      <svg width="14" height="14" viewBox="0 0 14 14">
        <path
          d="M2.5 7.4 5.6 10.4 11.5 3.8"
          fill="none"
          stroke="#1A0E08"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="20"
          strokeDashoffset={on ? 0 : 20}
          className={`transition-[stroke-dashoffset] delay-75 duration-300 motion-reduce:transition-none ${EASE}`}
        />
      </svg>
    </span>
  );
}

/** One sponsor the student can share with. The whole tile is the switch. */
export function SponsorTile({
  sponsor,
  on,
  onToggle,
}: {
  sponsor: ResumeSponsor;
  on: boolean;
  onToggle: () => void;
}) {
  // The tick only does its small settle when the student has just pressed it.
  const [pressed, setPressed] = useState(false);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`Share with ${sponsor.name}`}
      onClick={() => {
        setPressed(true);
        onToggle();
      }}
      className={`relative flex min-h-[100px] items-end rounded-[20px] px-5 pb-5 pt-10 text-left transition-colors duration-300 sm:items-center sm:gap-6 sm:py-0 sm:pl-6 sm:pr-5 ${EASE} ${FOCUS} ${
        on ? 'bg-accent/[0.09]' : 'bg-white/[0.035] hover:bg-white/[0.06]'
      }`}
    >
      {/* The logo sits in the middle of the space beside the tick. On a phone the tick moves up
          to the corner, so a wide logo isn't squeezed beside it. */}
      <span className="flex min-w-0 flex-1 items-center justify-center self-stretch [--logo-scale:1.2] sm:[--logo-scale:1.5]">
        <SponsorLogo
          sponsor={sponsor}
          className={`max-w-full transition-opacity duration-300 ${on ? 'opacity-100' : 'opacity-70'}`}
        />
      </span>
      <span className="absolute right-2 top-2 sm:static sm:flex-none">
        <Tick on={on} pressed={pressed} />
      </span>
    </button>
  );
}

/** A small sheet of paper standing in for the uploaded resume. */
export function PaperPage({ name }: { name?: string }) {
  const section = (lines: string[]) => (
    <>
      <div className="mt-[9%] h-[3.2%] w-[38%] rounded-sm bg-[#141414]/70" />
      {lines.map((width, i) => (
        <div key={i} className="mt-[4%] h-[2%] rounded-sm bg-[#CFCAC1]" style={{ width }} />
      ))}
    </>
  );
  return (
    <div
      aria-hidden="true"
      className="h-[170px] w-[132px] flex-none -rotate-2 overflow-hidden rounded-md bg-paper px-[12px] pt-[14px] text-[#141414] shadow-[0_18px_30px_-12px_rgba(0,0,0,0.7)] sm:h-[216px] sm:w-[168px] sm:px-4 sm:pt-4"
    >
      {name ? (
        <div className="truncate text-[12px] font-extrabold leading-4 tracking-[-0.02em] sm:text-[14px]">
          {name}
        </div>
      ) : (
        <div className="h-[5%] w-[64%] rounded-sm bg-[#141414]" />
      )}
      <div className="mt-[4%] h-[2%] w-[82%] rounded-sm bg-[#CFCAC1]" />
      {section(['100%', '62%'])}
      {section(['100%', '82%', '62%'])}
      {section(['100%', '82%'])}
    </div>
  );
}

export const INPUT = `h-[52px] w-full rounded-2xl bg-white/[0.035] px-4 text-[16px] text-cream placeholder:text-muted/60 outline-none transition-colors duration-200 hover:bg-white/[0.06] focus:bg-white/[0.07] ${FOCUS}`;

export function Field({
  label,
  className = '',
  ...input
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-2 block text-[14px] text-muted">{label}</span>
      <input {...input} className={INPUT} />
    </label>
  );
}

/** The four undergraduate classes on campus this academic year, first to graduate first. */
const classYears = () => {
  const now = new Date();
  const first = now.getMonth() >= 6 ? now.getFullYear() + 1 : now.getFullYear();
  return [first, first + 1, first + 2, first + 3];
};

/** Picks a graduation year with one press, or types one that isn't listed. */
export function YearPicker({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (year: number | null) => void;
}) {
  const years = classYears();
  const [other, setOther] = useState(value !== null && !years.includes(value));
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-[14px] text-muted">Class year</legend>
      <div className="grid grid-cols-5 gap-2">
        {years.map((year) => {
          const on = !other && value === year;
          return (
            <button
              key={year}
              type="button"
              aria-pressed={on}
              onClick={() => {
                setOther(false);
                onChange(year);
              }}
              className={`h-[52px] rounded-2xl text-[16px] transition-colors duration-200 ${FOCUS} ${
                on
                  ? 'bg-accent/[0.14] font-bold text-cream'
                  : 'bg-white/[0.035] text-soft hover:bg-white/[0.06]'
              }`}
            >
              <span className="sm:hidden">’{String(year).slice(2)}</span>
              <span className="hidden sm:inline">{year}</span>
            </button>
          );
        })}
        {other ? (
          <input
            autoFocus
            inputMode="numeric"
            aria-label="Graduation year"
            placeholder="Year"
            maxLength={4}
            value={value ?? ''}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '');
              onChange(digits.length === 4 ? Number(digits) : null);
            }}
            className={`${INPUT} px-2 text-center`}
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setOther(true);
              onChange(null);
            }}
            className={`h-[52px] rounded-2xl bg-white/[0.035] text-[16px] text-soft transition-colors duration-200 hover:bg-white/[0.06] ${FOCUS}`}
          >
            Other
          </button>
        )}
      </div>
    </fieldset>
  );
}

/** A quiet text button, used for the small actions around the panel. */
export function QuietButton({
  children,
  onClick,
  className = '',
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-[44px] items-center rounded-md text-[15px] text-soft underline decoration-white/30 underline-offset-4 transition-colors hover:text-cream hover:decoration-white/60 disabled:opacity-50 ${FOCUS} ${className}`}
    >
      {children}
    </button>
  );
}

/** The eyebrow, heading and one line under it that open every resume bank page. */
export function Lead({
  eyebrow,
  heading,
  sub,
  dir = 1,
  hidden = false,
}: {
  eyebrow: ReactNode;
  heading: string;
  sub: string;
  dir?: 1 | -1;
  /** Keeps the space while the first answer is still loading. */
  hidden?: boolean;
}) {
  return (
    <>
      <div className="mb-4 flex h-4 items-center whitespace-pre font-mono text-[12.5px] uppercase leading-4 tracking-[0.14em] text-muted">
        {eyebrow}
      </div>
      <div className={hidden ? 'invisible' : ''}>
        <Swap id={heading} dir={dir} itemClassName="py-[0.06em]">
          <h1 className="text-[clamp(32px,4.4vw,44px)] font-extrabold leading-[1.12] tracking-[-0.035em] text-cream">
            {heading}
          </h1>
        </Swap>
        <Swap id={sub} dir={dir} className="mt-2">
          <p className="text-[16px] leading-6 text-muted">{sub}</p>
        </Swap>
      </div>
    </>
  );
}

export const PRIMARY =
  'inline-flex h-[52px] items-center justify-center overflow-hidden rounded-full bg-accent text-[15px] font-bold text-accent-ink transition-[background-color,color,transform] duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream';

/** The one peach button on a page. Its label rolls when what it does changes. */
export function PrimaryButton({
  label,
  onClick,
  disabled,
  dir = 1,
  type = 'button',
  className = 'w-[188px]',
}: {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  dir?: 1 | -1;
  type?: 'button' | 'submit';
  /** The width is fixed so the row doesn't reflow as the label changes. */
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`${PRIMARY} enabled:hover:-translate-y-0.5 disabled:bg-accent/[0.16] disabled:text-cream/45 ${className}`}
    >
      <Swap id={label} dir={dir} ms={460}>
        <span className="block whitespace-nowrap leading-[22px]">{label}</span>
      </Swap>
    </button>
  );
}
