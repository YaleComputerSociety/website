'use client';

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';

import { Shell } from '@components/site/ui';
import {
  ApiError,
  capitalize,
  countWord,
  messageFrom,
  shortDate,
  sponsorApi,
  type SponsorView,
} from '@lib/resume-bank/client';
import { LOGIN_LINK_MINUTES } from '@lib/resume-bank/config';

import { INPUT, Lead, PRIMARY, PrimaryButton, QuietButton, SponsorLogo } from './parts';
import { Swap } from './Swap';

const PANE = 'min-h-[220px]';
const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
const QUIET_LINK = `inline-flex min-h-[44px] items-center rounded-md text-[15px] text-soft underline decoration-white/30 underline-offset-4 transition-colors hover:text-cream hover:decoration-white/60 ${FOCUS}`;

/** What a sponsor's contact sees: a sign-in by emailed link, then the students who chose them. */
export default function SponsorBank() {
  const [status, setStatus] = useState<'loading' | 'signed-out' | 'sent' | 'ready' | 'failed'>(
    'loading'
  );
  const [view, setView] = useState<SponsorView | null>(null);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dir, setDir] = useState<1 | -1>(1);
  const [year, setYear] = useState<number | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    sponsorApi
      .students()
      .then((answer) => {
        setView(answer);
        setStatus('ready');
      })
      .catch((e) => setStatus(e instanceof ApiError && e.status === 401 ? 'signed-out' : 'failed'));
  }, []);

  const emailLooksRight = /^\S+@\S+\.\S+$/.test(email.trim());

  async function sendLink() {
    if (busy || !emailLooksRight) return;
    setBusy(true);
    setError('');
    try {
      await sponsorApi.sendLink(email.trim());
      setDir(1);
      setStatus('sent');
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    try {
      await sponsorApi.signOut();
    } catch {
      // The cookie may already be gone, and the sign-in screen is the right place either way.
    }
    setBusy(false);
    setView(null);
    setEmail('');
    setDir(-1);
    setStatus('signed-out');
  }

  const students = useMemo(() => view?.students ?? [], [view]);
  const years = useMemo(
    () => Array.from(new Set(students.map((s) => s.classYear))).sort((a, b) => a - b),
    [students]
  );
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase();
    return students.filter(
      (s) =>
        (year === null || s.classYear === year) &&
        (!words || `${s.name} ${s.major}`.toLowerCase().includes(words))
    );
  }, [students, year, query]);

  // ---------- What this screen says ----------

  let eyebrow = 'Resume bank, for sponsors';
  let heading = 'See the resumes students shared with you';
  let sub = "Enter your work email and we'll send you a sign-in link.";
  if (status === 'failed') {
    heading = "The resume bank didn't load";
    sub = 'Reload the page to try again.';
  } else if (status === 'sent') {
    heading = 'Check your inbox';
    sub = 'If that address is on a sponsor’s list, a sign-in link is on its way.';
  } else if (status === 'ready' && view) {
    eyebrow = `Resume bank, ${view.sponsor.name}`;
    const n = students.length;
    heading = n
      ? `${capitalize(countWord(n))} student${n === 1 ? ' shares a resume' : 's share their resumes'} with you`
      : 'No one has shared a resume yet';
    sub = n
      ? `Each of them chose ${view.sponsor.name}. A student who opts out leaves this list.`
      : `Students choose their sponsors one at a time. They appear here once they pick ${view.sponsor.name}.`;
  }

  // ---------- The panel's content ----------

  const filterButton = (label: string, value: number | null) => {
    const on = year === value;
    return (
      <button
        key={label}
        type="button"
        aria-pressed={on}
        onClick={() => setYear(value)}
        className={`h-[44px] rounded-2xl px-4 text-[15px] transition-colors duration-200 ${FOCUS} ${
          on
            ? 'bg-accent/[0.14] font-bold text-cream'
            : 'bg-white/[0.035] text-soft hover:bg-white/[0.06]'
        }`}
      >
        {label}
      </button>
    );
  };

  let paneId: string = status;
  let pane: ReactNode = <div className={PANE} />;
  if (status === 'signed-out') {
    pane = (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendLink();
        }}
        className={`flex flex-col justify-center px-6 py-9 sm:px-14 ${PANE}`}
      >
        <label htmlFor="sponsor-email" className="mb-2 text-[14px] text-muted">
          Work email
        </label>
        <input
          id="sponsor-email"
          type="email"
          autoComplete="email"
          autoFocus
          placeholder="you@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full bg-transparent text-[26px] font-extrabold leading-[1.2] tracking-[-0.03em] text-cream caret-accent outline-none placeholder:text-white/20 sm:text-[32px]"
        />
        <button type="submit" hidden />
      </form>
    );
  } else if (status === 'sent') {
    pane = (
      <div className={`flex flex-col justify-center px-6 py-9 sm:px-14 ${PANE}`}>
        <p className="text-[26px] font-extrabold leading-[1.2] tracking-[-0.03em] text-cream [overflow-wrap:anywhere] sm:text-[32px]">
          {email.trim()}
        </p>
        <p className="mt-4 text-[14px] text-muted">
          The link works once, for {LOGIN_LINK_MINUTES} minutes. Open it in this browser.
        </p>
      </div>
    );
  } else if (status === 'ready' && view) {
    paneId = 'list';
    pane = students.length ? (
      <div className="p-4 sm:p-7">
        {students.length > 6 && (
          <div className="mb-4 flex flex-wrap items-center gap-2 sm:mb-5">
            <input
              type="search"
              aria-label="Search by name or major"
              placeholder="Search by name or major"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className={`${INPUT} !h-[44px] w-full sm:w-auto sm:min-w-[200px] sm:flex-1`}
            />
            {years.length > 1 && (
              <>
                {filterButton('All', null)}
                {years.map((y) => filterButton(String(y), y))}
              </>
            )}
          </div>
        )}
        <ul className="grid gap-3">
          {shown.map((student, i) => (
            <li
              key={student.id}
              className="rb-rise flex flex-wrap items-center gap-x-8 gap-y-2 rounded-[20px] bg-white/[0.035] px-5 py-4 sm:px-7 sm:py-5"
              style={{ '--rb-delay': `${Math.min(i, 8) * 45}ms` } as CSSProperties}
            >
              <div className="min-w-0 flex-[1_1_300px]">
                <p className="text-[19px] font-extrabold leading-[1.2] tracking-[-0.02em] text-cream">
                  {student.name}
                </p>
                <p className="mt-1 text-[14px] text-muted">
                  Class of {student.classYear}
                  {student.major ? `, ${student.major}` : ''},{' '}
                  <a
                    href={`mailto:${student.email}`}
                    className="text-soft [overflow-wrap:anywhere] hover:text-cream hover:underline hover:underline-offset-4"
                  >
                    {student.email}
                  </a>
                </p>
              </div>
              <p className="font-mono text-[13px] text-muted">
                Updated {shortDate(student.resumeUpdatedAt)}
              </p>
              <div className="flex gap-x-6">
                <a
                  href={`/api/resume-bank/sponsor/resume/${student.id}`}
                  target="_blank"
                  rel="noopener"
                  className={QUIET_LINK}
                >
                  Open
                </a>
                <a
                  href={`/api/resume-bank/sponsor/resume/${student.id}?download=1`}
                  className={QUIET_LINK}
                >
                  Download
                </a>
              </div>
            </li>
          ))}
        </ul>
        {shown.length === 0 && (
          <p className="px-2 py-8 text-[15px] text-muted">No one matches that search.</p>
        )}
      </div>
    ) : (
      <div className={`grid place-items-center p-10 ${PANE}`}>
        <SponsorLogo sponsor={view.sponsor} scale={1.8} className="max-w-full opacity-70" />
      </div>
    );
  }

  return (
    <main className="min-h-[70vh] pb-28 pt-12 sm:pt-16">
      <Shell>
        {/* Remounts once the first answer arrives, so nothing animates on load. */}
        <div key={status === 'loading' ? 'loading' : 'loaded'} className="mx-auto max-w-[880px]">
          <Lead
            eyebrow={eyebrow}
            heading={heading}
            sub={sub}
            dir={dir}
            hidden={status === 'loading'}
          />

          <div className="mt-7 overflow-hidden rounded-[28px] bg-panel">
            <Swap id={paneId} axis="x" dir={dir} ms={640}>
              {pane}
            </Swap>
          </div>

          <div className="mt-5 flex min-h-[52px] flex-wrap items-center justify-end gap-x-6 gap-y-2">
            {error && (
              <p role="alert" className="mr-auto text-[14px] text-accent">
                {error}
              </p>
            )}
            {status === 'signed-out' && (
              <PrimaryButton
                label={busy ? 'Sending' : 'Email me a link'}
                onClick={sendLink}
                disabled={!emailLooksRight || busy}
              />
            )}
            {status === 'sent' && (
              <QuietButton
                onClick={() => {
                  setDir(-1);
                  setStatus('signed-out');
                }}
              >
                Use a different email
              </QuietButton>
            )}
            {status === 'ready' && view && (
              <>
                <p className="mr-auto text-[14px] text-muted [overflow-wrap:anywhere]">
                  Signed in as {view.email}
                </p>
                <QuietButton onClick={signOut} disabled={busy}>
                  Sign out
                </QuietButton>
                {students.length > 0 && (
                  <>
                    <a href="/api/resume-bank/sponsor/students?format=csv" className={QUIET_LINK}>
                      Download the list
                    </a>
                    <a
                      href="/api/resume-bank/sponsor/book"
                      className={`${PRIMARY} px-7 hover:-translate-y-0.5`}
                    >
                      Download all resumes
                    </a>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </Shell>
    </main>
  );
}
