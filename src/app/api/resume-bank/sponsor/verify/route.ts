export const dynamic = 'force-dynamic';

import { getKv } from '@lib/resume-bank/backends';
import { findSponsor } from '@lib/resume-bank/config';
import { fail, json, sameOrigin, setSponsorCookie } from '@lib/resume-bank/session';
import { redeemLoginToken, sponsorForContact } from '@lib/resume-bank/store';
import { hashLoginToken } from '@lib/resume-bank/tokens';
import { readJson } from '@lib/resume-bank/views';

/** Trades the token from an emailed link for a sponsor session: `{ token }`. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail('Bad origin.', 403);

  const body = await readJson(request);
  if (typeof body.token !== 'string' || !body.token) return fail('Missing token.', 400);

  const kv = getKv();
  const session = await redeemLoginToken(kv, hashLoginToken(body.token));
  // The contact may have been removed after the link was sent.
  const stillAllowed =
    session && (await sponsorForContact(kv, session.email)) === session.sponsorId;
  if (!session || !stillAllowed) {
    return fail('That sign-in link has expired or was already used. Request a new one.', 401);
  }

  const response = json({ ok: true, sponsor: findSponsor(session.sponsorId) });
  setSponsorCookie(response, session);
  return response;
}
