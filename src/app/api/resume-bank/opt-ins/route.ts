export const dynamic = 'force-dynamic';

import { getKv } from '@lib/resume-bank/backends';
import { currentNetid, fail, json, sameOrigin } from '@lib/resume-bank/session';
import { setOptIn } from '@lib/resume-bank/store';
import { readJson } from '@lib/resume-bank/views';

/** Turns sharing with one sponsor on or off: `{ sponsorId, optedIn }`. */
export async function PUT(request: Request) {
  const netid = await currentNetid();
  if (!netid) return fail('Sign in with your Yale NetID.', 401);
  if (!sameOrigin(request)) return fail('Bad origin.', 403);

  const body = await readJson(request);
  if (typeof body.sponsorId !== 'string' || typeof body.optedIn !== 'boolean') {
    return fail('Send a sponsorId and optedIn.', 400);
  }

  const result = await setOptIn(getKv(), netid, body.sponsorId, body.optedIn, new Date());
  if (!result.ok) return fail(result.error, 400);
  return json({ optIns: result.optIns });
}
