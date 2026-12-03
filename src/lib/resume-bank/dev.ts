// Tools for trying the resume bank on your own computer. None of this exists in production.

import type { EmailMessage } from './email';

/**
 * True only under `next dev` with RESUME_BANK_DEV_TOOLS=1, which `npm run dev:resume-bank`
 * sets. A deployed site always runs with NODE_ENV=production, so the test sign-in and the
 * outbox can't be switched on there.
 */
export const devToolsOn = () =>
  process.env.NODE_ENV === 'development' && process.env.RESUME_BANK_DEV_TOOLS === '1';

/** The only people the test sign-in can become. `board1` is on the dev script's admin list. */
export const TEST_NETIDS = ['stu1', 'stu2', 'board1'];

export type OutboxEmail = { at: string; to: string; subject: string; text: string; link: string };

// Kept on globalThis so it survives Next's module reloads while you edit.
const store = globalThis as typeof globalThis & { __resumeBankOutbox?: OutboxEmail[] };

/** Keeps a copy of an email that would have been sent, newest first. */
export function keepInOutbox(message: EmailMessage) {
  const outbox = (store.__resumeBankOutbox ??= []);
  outbox.unshift({
    at: new Date().toISOString(),
    to: message.to,
    subject: message.subject,
    text: message.text,
    link: message.text.match(/https?:\/\/\S+/)?.[0] ?? '',
  });
  outbox.length = Math.min(outbox.length, 200);
}

export const readOutbox = () => store.__resumeBankOutbox ?? [];
