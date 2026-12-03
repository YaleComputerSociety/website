export const dynamic = 'force-dynamic';

import { clearSponsorCookie, fail, json, sameOrigin } from '@lib/resume-bank/session';

export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail('Bad origin.', 403);
  const response = json({ ok: true });
  clearSponsorCookie(response);
  return response;
}
