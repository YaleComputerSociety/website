export const dynamic = 'force-dynamic';

import { devToolsOn, readOutbox } from '@lib/resume-bank/dev';
import { currentNetid, currentSponsor, fail, json } from '@lib/resume-bank/session';

/** Local testing only: the emails that would have been sent, and who this browser is signed in as. */
export async function GET() {
  if (!devToolsOn()) return fail('Not found.', 404);
  return json({
    emails: readOutbox(),
    netid: await currentNetid(),
    sponsor: (await currentSponsor())?.email ?? null,
  });
}
