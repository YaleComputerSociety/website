'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { Shell } from '@components/site/ui';
import { messageFrom, shortDateTime } from '@lib/resume-bank/client';
import type { OutboxEmail } from '@lib/resume-bank/dev';

import { Lead, QuietButton } from './parts';

type Bench = { emails: OutboxEmail[]; netid: string | null; sponsor: string | null };

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
const LINK = `text-cream underline decoration-white/30 underline-offset-4 hover:decoration-white/60 ${FOCUS}`;

const PEOPLE = [
  { netid: 'stu1', label: 'Student one' },
  { netid: 'stu2', label: 'Student two' },
  { netid: 'board1', label: 'Board member' },
];

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-14">
    <h2 className="mb-4 text-[22px] font-extrabold tracking-[-0.025em] text-cream">{title}</h2>
    {children}
  </section>
);

const Page = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener" className={LINK}>
    {children}
  </a>
);

/** Local testing only: become a test person, and read the emails that would have been sent. */
export default function DevBench() {
  const [bench, setBench] = useState<Bench | null>(null);
  const [error, setError] = useState('');

  const refresh = useCallback(
    () =>
      fetch('/api/resume-bank/dev/outbox')
        .then((response) => response.json())
        .then(setBench)
        .catch(() => {}),
    []
  );

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 2500);
    return () => clearInterval(timer);
  }, [refresh]);

  async function become(netid: string | null) {
    setError('');
    try {
      const response = await fetch('/api/resume-bank/dev/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ netid }),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      await refresh();
    } catch (e) {
      setError(messageFrom(e));
    }
  }

  const emails = bench?.emails ?? [];

  return (
    <main className="min-h-[70vh] pb-28 pt-12 sm:pt-16">
      <Shell>
        <div className="mx-auto max-w-[880px]">
          <Lead
            eyebrow="Resume bank, test bench"
            heading="Try the whole thing on this computer"
            sub="Nothing leaves this machine. Emails land in the outbox below instead of being sent."
          />

          <Section title="Who this browser is">
            <div className="flex flex-wrap items-center gap-2">
              {PEOPLE.map((person) => {
                const on = bench?.netid === person.netid;
                return (
                  <button
                    key={person.netid}
                    type="button"
                    aria-pressed={on}
                    onClick={() => become(person.netid)}
                    className={`h-[52px] rounded-2xl px-5 text-[16px] transition-colors duration-200 ${FOCUS} ${
                      on
                        ? 'bg-accent/[0.14] font-bold text-cream'
                        : 'bg-white/[0.035] text-soft hover:bg-white/[0.06]'
                    }`}
                  >
                    {person.label}
                  </button>
                );
              })}
              {bench?.netid && (
                <QuietButton onClick={() => become(null)} className="ml-3">
                  Sign out
                </QuietButton>
              )}
            </div>
            <p className="mt-3 text-[14px] text-muted">
              {bench?.netid ? `Signed in with the NetID ${bench.netid}.` : 'Not signed in.'}
              {bench?.sponsor ? ` Also signed in as the sponsor contact ${bench.sponsor}.` : ''}
            </p>
            {error && (
              <p role="alert" className="mt-2 text-[14px] text-accent">
                {error}
              </p>
            )}
          </Section>

          <Section title="Walk through it">
            <ol className="grid max-w-[720px] list-decimal gap-3 pl-5 text-[15px] leading-6 text-soft marker:font-mono marker:text-[13px] marker:text-muted">
              <li>
                As the board member, open the <Page href="/resume-bank/admin">board page</Page> and
                add recruiter@example.com as a contact for one sponsor.
              </li>
              <li>
                As student one, open the <Page href="/resume-bank">student page</Page>. Add any PDF,
                pick that sponsor, and fill in your details.
              </li>
              <li>
                The confirmation email appears in the outbox below. Open its link and confirm.
              </li>
              <li>
                Open the <Page href="/sponsors/resumes">sponsor page</Page> and enter
                recruiter@example.com. The sign-in email appears in the outbox, and its link shows
                the student you just shared.
              </li>
              <li>
                On the board page, add an event three days from today and run the reminder check.
                The reminder appears in the outbox.
              </li>
            </ol>
          </Section>

          <Section title="Outbox">
            {emails.length === 0 ? (
              <p className="text-[15px] text-muted">
                No emails yet. Each one the site would send shows up here within a few seconds.
              </p>
            ) : (
              <ul className="grid gap-3 rounded-[28px] bg-panel p-4 sm:p-7">
                {emails.map((email, i) => (
                  <li
                    key={`${email.at}-${emails.length - i}`}
                    className="rb-rise rounded-[20px] bg-white/[0.035] px-5 py-4 sm:px-7"
                  >
                    <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
                      <p className="min-w-0 flex-[1_1_300px] text-[17px] font-extrabold tracking-[-0.02em] text-cream">
                        {email.subject}
                      </p>
                      {email.link && (
                        <a href={email.link} target="_blank" rel="noopener" className={LINK}>
                          Open its link
                        </a>
                      )}
                    </div>
                    <p className="mt-1 font-mono text-[13px] text-muted [overflow-wrap:anywhere]">
                      To {email.to}, {shortDateTime(email.at)}
                    </p>
                    <details className="mt-2">
                      <summary
                        className={`cursor-pointer text-[14px] text-soft hover:text-cream ${FOCUS}`}
                      >
                        Read it
                      </summary>
                      <p className="mt-2 whitespace-pre-wrap text-[14px] leading-6 text-soft [overflow-wrap:anywhere]">
                        {email.text}
                      </p>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </Shell>
    </main>
  );
}
