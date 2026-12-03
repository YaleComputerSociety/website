export const dynamic = 'force-dynamic';

import { getKv } from '@lib/resume-bank/backends';
import {
  LOGIN_LINKS_PER_ADDRESS,
  LOGIN_LINKS_PER_HOUR,
  LOGIN_LINK_MINUTES,
  baseUrl,
  findSponsor,
} from '@lib/resume-bank/config';
import { getSender, sponsorLoginEmail } from '@lib/resume-bank/email';
import { fail, json, sameOrigin } from '@lib/resume-bank/session';
import { saveLoginToken, sponsorForContact, withinRateLimit } from '@lib/resume-bank/store';
import { hashLoginToken, newLoginToken } from '@lib/resume-bank/tokens';
import { isEmail, normalizeEmail } from '@lib/resume-bank/validate';
import { readJson } from '@lib/resume-bank/views';

/**
 * Emails a sign-in link to a sponsor contact: `{ email }`.
 * The answer is the same whether or not the address is on a sponsor's list, so this
 * can't be used to find out who the contacts are.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail('Bad origin.', 403);

  const body = await readJson(request);
  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';
  if (!isEmail(email)) return fail('Enter a valid email address.', 400);

  const kv = getKv();
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (!(await withinRateLimit(kv, `login-ip:${ip}`, 30, 3600))) {
    return fail('Too many sign-in links requested. Try again in an hour.', 429);
  }

  const sponsorId = await sponsorForContact(kv, email);
  const sponsor = sponsorId ? findSponsor(sponsorId) : undefined;
  // The per-address limits only count real contacts and never change the answer, so a
  // stranger can't lock a contact out or learn who the contacts are. One visitor can't
  // use up an address's allowance either, because the first limit is per visitor.
  const mayEmail =
    sponsor &&
    (await withinRateLimit(kv, `login:${ip}:${email}`, LOGIN_LINKS_PER_HOUR, 3600)) &&
    (await withinRateLimit(kv, `login:${email}`, LOGIN_LINKS_PER_ADDRESS, 3600));
  if (sponsor && mayEmail) {
    const token = newLoginToken();
    await saveLoginToken(
      kv,
      hashLoginToken(token),
      { sponsorId: sponsor.id, email },
      LOGIN_LINK_MINUTES * 60
    );
    // The link opens a page with a button. The token is only spent when that button
    // posts it back, so a mail scanner that opens the link can't use it up.
    const url = `${baseUrl()}/sponsors/resumes/verify?token=${encodeURIComponent(token)}`;
    await getSender()(
      [sponsorLoginEmail(email, sponsor.name, url)],
      `resume-bank/login/${hashLoginToken(token)}`
    );
  }

  return json({ ok: true });
}
