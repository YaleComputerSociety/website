export const dynamic = 'force-dynamic';

import { getKv } from '@lib/resume-bank/backends';
import { linkPage } from '@lib/resume-bank/html';
import { jwtSecret } from '@lib/resume-bank/session';
import { confirmEmail } from '@lib/resume-bank/store';
import { readEmailToken } from '@lib/resume-bank/tokens';

const claimsFrom = (request: Request) => {
  const token = new URL(request.url).searchParams.get('t') ?? '';
  return readEmailToken(token, jwtSecret());
};

const invalid = () =>
  linkPage(
    'That link has expired',
    'Open the resume bank and save your details again to get a new confirmation email.',
    { status: 400, link: { label: 'Open the resume bank', href: '/resume-bank' } }
  );

/** The link in a confirmation email. It only shows a button (see html.ts for why). */
export async function GET(request: Request) {
  if (!claimsFrom(request)) return invalid();
  return linkPage(
    'Confirm your email',
    'Sponsors you share your resume with will see this address, and resume reminders go to it.',
    { button: { label: 'Confirm my email' } }
  );
}

/** Confirms the address, as long as it is still the one on the student's profile. */
export async function POST(request: Request) {
  const claims = claimsFrom(request);
  if (!claims || !(await confirmEmail(getKv(), claims.netid, claims.email))) return invalid();
  return linkPage('Email confirmed', 'You can now choose which sponsors see your resume.', {
    link: { label: 'Open the resume bank', href: '/resume-bank' },
  });
}
