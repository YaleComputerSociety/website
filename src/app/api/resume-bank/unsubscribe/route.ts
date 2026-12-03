export const dynamic = 'force-dynamic';

import { getKv } from '@lib/resume-bank/backends';
import { linkPage } from '@lib/resume-bank/html';
import { jwtSecret } from '@lib/resume-bank/session';
import { setReminders } from '@lib/resume-bank/store';
import { readUnsubscribeToken } from '@lib/resume-bank/tokens';

const netidFrom = (request: Request) => {
  const token = new URL(request.url).searchParams.get('t') ?? '';
  return readUnsubscribeToken(token, jwtSecret());
};

const invalid = () =>
  linkPage('That link is not valid', 'Open the link from your latest reminder email.', {
    status: 400,
  });

/** The link in a reminder email. It only shows a button (see html.ts for why). */
export async function GET(request: Request) {
  if (!netidFrom(request)) return invalid();
  return linkPage(
    'Stop resume reminders?',
    "You won't get monthly or pre-event reminders. Your resume and your sponsor choices stay as they are.",
    { button: { label: 'Stop reminders' } }
  );
}

/** The button above, and the one-click unsubscribe that mail apps send. */
export async function POST(request: Request) {
  const netid = netidFrom(request);
  if (!netid) return invalid();
  await setReminders(getKv(), netid, false);
  return linkPage('Reminders are off', 'You can turn them back on any time from the resume bank.');
}
