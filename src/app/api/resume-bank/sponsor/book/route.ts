export const dynamic = 'force-dynamic';
export const maxDuration = 60;

import { getFiles, getKv } from '@lib/resume-bank/backends';
import { resumeBookStream } from '@lib/resume-bank/book';
import { currentSponsor, fail } from '@lib/resume-bank/session';
import { listSharedWith, logAccess } from '@lib/resume-bank/store';

/** Downloads every resume shared with the signed-in sponsor as one zip, with a CSV index. */
export async function GET() {
  const session = await currentSponsor();
  if (!session) return fail('Sign in with the link we emailed you.', 401);

  const kv = getKv();
  const records = await listSharedWith(kv, session.sponsorId);
  if (records.length === 0) return fail('No students are sharing a resume with you yet.', 404);

  await logAccess(kv, {
    at: new Date().toISOString(),
    sponsorId: session.sponsorId,
    email: session.email,
    action: 'download-book',
    count: records.length,
  });

  const date = new Date().toISOString().slice(0, 10);
  return new Response(resumeBookStream(records, getFiles()), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="ycs-resume-book-${session.sponsorId}-${date}.zip"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
