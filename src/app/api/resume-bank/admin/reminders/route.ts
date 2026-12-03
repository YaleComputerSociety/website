export const dynamic = 'force-dynamic';
export const maxDuration = 60;

import { getKv } from '@lib/resume-bank/backends';
import { baseUrl } from '@lib/resume-bank/config';
import { getSender } from '@lib/resume-bank/email';
import { runReminders } from '@lib/resume-bank/reminders';
import { currentAdmin, fail, json, jwtSecret, sameOrigin } from '@lib/resume-bank/session';

/**
 * Runs the reminder check now instead of waiting for the daily cron. It sends only what
 * is due and not yet sent, so pressing it twice never emails anyone twice.
 */
export async function POST(request: Request) {
  if (!(await currentAdmin())) return fail('Board members only.', 403);
  if (!sameOrigin(request)) return fail('Bad origin.', 403);

  const report = await runReminders(getKv(), getSender(), {
    now: new Date(),
    baseUrl: baseUrl(),
    secret: jwtSecret(),
  });
  return json({ report });
}
