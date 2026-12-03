export const dynamic = 'force-dynamic';
export const maxDuration = 60;

import { timingSafeEqual } from 'node:crypto';

import { getKv } from '@lib/resume-bank/backends';
import { baseUrl } from '@lib/resume-bank/config';
import { getSender } from '@lib/resume-bank/email';
import { runReminders } from '@lib/resume-bank/reminders';
import { fail, json, jwtSecret } from '@lib/resume-bank/session';

/** Vercel Cron sends `Authorization: Bearer <CRON_SECRET>` with each scheduled call. */
function fromCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const encoder = new TextEncoder();
  const given = encoder.encode(request.headers.get('authorization') ?? '');
  const expected = encoder.encode(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Daily check (see vercel.json) that sends the monthly and pre-event reminders that are due. */
export async function GET(request: Request) {
  if (!fromCron(request)) return fail('Not allowed.', 401);

  const report = await runReminders(getKv(), getSender(), {
    now: new Date(),
    baseUrl: baseUrl(),
    secret: jwtSecret(),
  });
  return json({ report });
}
