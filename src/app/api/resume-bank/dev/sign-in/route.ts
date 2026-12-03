export const dynamic = 'force-dynamic';

import jwt from 'jsonwebtoken';

import { TEST_NETIDS, devToolsOn } from '@lib/resume-bank/dev';
import { fail, json, jwtSecret, sameOrigin } from '@lib/resume-bank/session';
import { readJson } from '@lib/resume-bank/views';

/**
 * Local testing only: signs this browser in as one of the test NetIDs without Yale CAS,
 * or signs it out with `{ netid: null }`.
 */
export async function POST(request: Request) {
  if (!devToolsOn()) return fail('Not found.', 404);
  if (!sameOrigin(request)) return fail('Bad origin.', 403);

  const { netid } = await readJson(request);
  const response = json({ ok: true });
  if (netid === null) {
    response.cookies.delete('token');
    return response;
  }
  if (typeof netid !== 'string' || !TEST_NETIDS.includes(netid)) {
    return fail(`Choose one of ${TEST_NETIDS.join(', ')}.`, 400);
  }
  response.cookies.set('token', jwt.sign({ netid }, jwtSecret(), { expiresIn: '1d' }), {
    path: '/',
    maxAge: 60 * 60 * 24,
    httpOnly: true,
    sameSite: 'strict',
  });
  return response;
}
