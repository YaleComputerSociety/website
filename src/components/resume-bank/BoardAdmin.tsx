'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';

import { Shell } from '@components/site/ui';
import {
  ApiError,
  boardApi,
  capitalize,
  countWord,
  messageFrom,
  shortDateTime,
  shortDay,
  type BoardSponsor,
  type BoardView,
} from '@lib/resume-bank/client';
import { EVENT_REMINDER_LEAD_DAYS } from '@lib/resume-bank/config';
import type { AccessLogEntry } from '@lib/resume-bank/types';

import { INPUT, Lead, PRIMARY, QuietButton, SponsorLogo } from './parts';

const SIGN_IN_HREF = '/api/auth/redirect?from=/resume-bank/admin';
const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
const ADD = `h-[44px] flex-none rounded-2xl bg-white/[0.08] px-5 text-[15px] font-bold text-cream transition-colors duration-200 hover:bg-white/[0.13] disabled:opacity-40 ${FOCUS}`;
const SMALL_INPUT = `${INPUT} !h-[44px] !text-[15px]`;
const LOG_PAGE = 12;

/** Today's date in the reader's own time zone, as YYYY-MM-DD. */
const today = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const students = (n: number) => `${n} student${n === 1 ? '' : 's'}`;

function whatHappened(entry: AccessLogEntry) {
  if (entry.action === 'download-resume') return 'downloaded one resume';
  if (entry.action === 'download-book') return `downloaded all ${entry.count ?? 0} resumes`;
  if (entry.action === 'download-csv') return 'downloaded the list as a spreadsheet';
  return `opened the list of ${students(entry.count ?? 0)}`;
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-14">
    <h2 className="mb-4 text-[22px] font-extrabold tracking-[-0.025em] text-cream">{title}</h2>
    {children}
  </section>
);

/** One sponsor: who can sign in for it, and a field to add another person. */
function SponsorRow({
  sponsor,
  onChange,
  onError,
}: {
  sponsor: BoardSponsor;
  onChange: (contacts: string[]) => void;
  onError: (message: string) => void;
}) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);

  async function change(task: Promise<{ contacts: string[] }>, then?: () => void) {
    setBusy(true);
    onError('');
    try {
      onChange((await task).contacts);
      then?.();
    } catch (e) {
      onError(messageFrom(e));
    } finally {
      setBusy(false);
    }
  }

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (email.trim()) change(boardApi.addContact(sponsor.id, email.trim()), () => setEmail(''));
  };

  return (
    <li className="flex flex-wrap gap-x-8 gap-y-4 rounded-[20px] bg-white/[0.035] px-5 py-5 sm:px-7">
      <div className="w-full sm:w-[190px] sm:flex-none">
        <div className="flex h-[44px] items-center">
          <SponsorLogo sponsor={sponsor} scale={1.2} className="max-w-full" />
        </div>
        <p className="mt-1 font-mono text-[13px] text-muted">
          {sponsor.shared ? `${students(sponsor.shared)} sharing` : 'No students yet'}
        </p>
      </div>
      <div className="min-w-0 flex-1">
        <ul>
          {sponsor.contacts.map((contact) => (
            <li key={contact} className="rb-rise flex items-center justify-between gap-4">
              <span className="min-w-0 text-[15px] text-cream [overflow-wrap:anywhere]">
                {contact}
              </span>
              <QuietButton
                onClick={() => change(boardApi.removeContact(sponsor.id, contact))}
                disabled={busy}
              >
                Remove
              </QuietButton>
            </li>
          ))}
        </ul>
        {sponsor.contacts.length === 0 && (
          <p className="flex min-h-[44px] items-center text-[15px] text-muted">
            No one can sign in for {sponsor.name} yet.
          </p>
        )}
        <form onSubmit={add} className="mt-2 flex gap-2">
          <input
            type="email"
            aria-label={`Email of a contact at ${sponsor.name}`}
            placeholder="name@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={`${SMALL_INPUT} min-w-0 flex-1`}
          />
          <button type="submit" disabled={busy || !email.trim()} className={ADD}>
            Add
          </button>
        </form>
      </div>
    </li>
  );
}

/** The board's page: who signs in for each sponsor, the events that send reminders, and what sponsors did. */
export default function BoardAdmin() {
  const [status, setStatus] = useState<'loading' | 'not-allowed' | 'ready' | 'failed'>('loading');
  const [view, setView] = useState<BoardView | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState({ sponsorId: '', title: '', date: '' });
  const [reminderNote, setReminderNote] = useState('');
  const [wholeLog, setWholeLog] = useState(false);

  useEffect(() => {
    boardApi
      .overview()
      .then((answer) => {
        setView(answer);
        setDraft((now) => ({ ...now, sponsorId: answer.sponsors[0]?.id ?? '' }));
        setStatus('ready');
      })
      .catch((e) =>
        setStatus(e instanceof ApiError && e.status === 403 ? 'not-allowed' : 'failed')
      );
  }, []);

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setBusy(false);
    }
  }

  const addEvent = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const { events } = await boardApi.addEvent(draft);
      setView((now) => now && { ...now, events });
      setDraft({ ...draft, title: '', date: '' });
    });
  };

  const removeEvent = (id: string) =>
    run(async () => {
      const { events } = await boardApi.removeEvent(id);
      setView((now) => now && { ...now, events });
    });

  const runReminders = () =>
    run(async () => {
      setReminderNote('');
      const { report } = await boardApi.runReminders();
      const sent = report.reduce((sum, batch) => sum + batch.sent, 0);
      setReminderNote(
        sent
          ? `Sent ${sent} email${sent === 1 ? '' : 's'}.`
          : 'Nothing was due, so nothing was sent.'
      );
    });

  const sponsorName = (id: string) => view?.sponsors.find((s) => s.id === id)?.name ?? id;

  let heading = 'Board members only';
  let sub = 'Sign in with the NetID of a y/cs board member to manage the resume bank.';
  if (status === 'failed') {
    heading = "The resume bank didn't load";
    sub = 'Reload the page to try again.';
  } else if (status === 'ready' && view) {
    heading = view.students
      ? `${capitalize(countWord(view.students))} student${view.students === 1 ? '' : 's'} in the bank`
      : 'No students in the bank yet';
    sub = 'Choose who signs in for each sponsor, and add the events that send a reminder.';
  }

  const log = view?.log ?? [];
  const day = today();

  return (
    <main className="min-h-[70vh] pb-28 pt-12 sm:pt-16">
      <Shell>
        <div key={status === 'loading' ? 'loading' : 'loaded'} className="mx-auto max-w-[880px]">
          <Lead
            eyebrow="Resume bank, board"
            heading={heading}
            sub={sub}
            hidden={status === 'loading'}
          />

          {status === 'not-allowed' && (
            <a href={SIGN_IN_HREF} className={`${PRIMARY} mt-8 px-7 hover:-translate-y-0.5`}>
              Sign in with Yale
            </a>
          )}

          {status === 'ready' && view && (
            <div className="rb-rise">
              {error && (
                <p role="alert" className="mt-6 text-[14px] text-accent">
                  {error}
                </p>
              )}

              <Section title="Who signs in for each sponsor">
                <ul className="grid gap-3 rounded-[28px] bg-panel p-4 sm:p-7">
                  {view.sponsors.map((sponsor) => (
                    <SponsorRow
                      key={sponsor.id}
                      sponsor={sponsor}
                      onError={setError}
                      onChange={(contacts) =>
                        setView({
                          ...view,
                          sponsors: view.sponsors.map((s) =>
                            s.id === sponsor.id ? { ...s, contacts } : s
                          ),
                        })
                      }
                    />
                  ))}
                </ul>
              </Section>

              <Section title="Sponsor events">
                <div className="rounded-[28px] bg-panel p-4 sm:p-7">
                  <form onSubmit={addEvent} className="flex flex-wrap gap-2">
                    <select
                      aria-label="Sponsor"
                      value={draft.sponsorId}
                      onChange={(e) => setDraft({ ...draft, sponsorId: e.target.value })}
                      className={`${SMALL_INPUT} !w-auto flex-[1_1_170px] appearance-none`}
                    >
                      {view.sponsors.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label="What the event is"
                      placeholder="Tech talk and dinner"
                      value={draft.title}
                      onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                      className={`${SMALL_INPUT} !w-auto flex-[2_1_220px]`}
                    />
                    <input
                      type="date"
                      aria-label="Date"
                      min={day}
                      value={draft.date}
                      onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                      className={`${SMALL_INPUT} !w-auto flex-[1_1_150px] [color-scheme:dark]`}
                    />
                    <button
                      type="submit"
                      disabled={busy || !draft.title.trim() || !draft.date}
                      className={ADD}
                    >
                      Add event
                    </button>
                  </form>
                  {view.events.length > 0 && (
                    <ul className="mt-5 grid gap-3">
                      {view.events.map((event) => (
                        <li
                          key={event.id}
                          className={`rb-rise flex flex-wrap items-center gap-x-6 rounded-[20px] bg-white/[0.035] px-5 py-3 sm:px-7 ${
                            event.date < day ? 'opacity-50' : ''
                          }`}
                        >
                          <span className="w-[64px] flex-none font-mono text-[13px] text-muted">
                            {shortDay(event.date)}
                          </span>
                          {/* On a phone the title gets its own line under the date. */}
                          <span className="order-last min-w-0 basis-full pb-2 text-[15px] text-cream sm:order-none sm:flex-1 sm:basis-0 sm:pb-0">
                            {sponsorName(event.sponsorId)}, {event.title}
                          </span>
                          <QuietButton
                            onClick={() => removeEvent(event.id)}
                            disabled={busy}
                            className="ml-auto sm:ml-0"
                          >
                            Remove
                          </QuietButton>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-5 px-1 text-[14px] text-muted">
                    Every student with reminders on gets an email {EVENT_REMINDER_LEAD_DAYS} days
                    before each event.
                  </p>
                </div>
              </Section>

              <Section title="Reminders">
                <p className="max-w-[640px] text-[15px] leading-6 text-muted">
                  They go out on their own each morning: one at the start of the month, and one
                  before each sponsor event. Running the check now sends only what is due and
                  hasn&apos;t gone out yet.
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-x-6">
                  <QuietButton onClick={runReminders} disabled={busy}>
                    Run the check now
                  </QuietButton>
                  {reminderNote && <p className="rb-rise text-[15px] text-cream">{reminderNote}</p>}
                </div>
              </Section>

              <Section title="What sponsors did">
                {log.length === 0 ? (
                  <p className="text-[15px] text-muted">No sponsor has signed in yet.</p>
                ) : (
                  <>
                    <ul className="grid gap-y-3">
                      {log.slice(0, wholeLog ? log.length : LOG_PAGE).map((entry, i) => (
                        <li key={`${entry.at}-${i}`} className="flex flex-wrap gap-x-6">
                          <span className="w-[130px] flex-none font-mono text-[13px] leading-6 text-muted">
                            {shortDateTime(entry.at)}
                          </span>
                          <span className="min-w-0 flex-1 text-[15px] leading-6 text-cream">
                            {sponsorName(entry.sponsorId)} {whatHappened(entry)}
                            <span className="text-muted [overflow-wrap:anywhere]">
                              , {entry.email}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                    {!wholeLog && log.length > LOG_PAGE && (
                      <QuietButton onClick={() => setWholeLog(true)} className="mt-2">
                        Show all {log.length}
                      </QuietButton>
                    )}
                  </>
                )}
              </Section>
            </div>
          )}
        </div>
      </Shell>
    </main>
  );
}
