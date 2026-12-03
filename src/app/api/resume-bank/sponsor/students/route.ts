export const dynamic = 'force-dynamic';

import { getKv } from '@lib/resume-bank/backends';
import { findSponsor } from '@lib/resume-bank/config';
import { studentsCsv } from '@lib/resume-bank/book';
import { currentSponsor, fail, json } from '@lib/resume-bank/session';
import { listSharedWith, logAccess, toSharedStudent } from '@lib/resume-bank/store';

/** The students who currently share a resume with the signed-in sponsor. `?format=csv` downloads it. */
export async function GET(request: Request) {
  const session = await currentSponsor();
  if (!session) return fail('Sign in with the link we emailed you.', 401);

  const kv = getKv();
  const records = await listSharedWith(kv, session.sponsorId);
  const csv = new URL(request.url).searchParams.get('format') === 'csv';

  await logAccess(kv, {
    at: new Date().toISOString(),
    sponsorId: session.sponsorId,
    email: session.email,
    action: csv ? 'download-csv' : 'view-list',
    count: records.length,
  });

  if (csv) {
    return new Response(studentsCsv(records), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="ycs-resume-bank-${session.sponsorId}.csv"`,
        'Cache-Control': 'private, no-store',
      },
    });
  }

  return json({
    sponsor: findSponsor(session.sponsorId),
    email: session.email,
    students: records.map(toSharedStudent),
  });
}
