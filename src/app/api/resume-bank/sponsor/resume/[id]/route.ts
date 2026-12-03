export const dynamic = 'force-dynamic';

import { getFiles, getKv } from '@lib/resume-bank/backends';
import { currentSponsor, fail, pdfHeaders } from '@lib/resume-bank/session';
import { getSharedByPublicId, logAccess } from '@lib/resume-bank/store';
import { sponsorFilename } from '@lib/resume-bank/validate';

/** One student's resume, only while that student is opted in to the signed-in sponsor. */
export async function GET(request: Request, { params }: { params: { id: string } }) {
  const session = await currentSponsor();
  if (!session) return fail('Sign in with the link we emailed you.', 401);

  const kv = getKv();
  const record = await getSharedByPublicId(kv, session.sponsorId, params.id);
  const file = record && (await getFiles().open(record.resume.path));
  // The same answer for "no such student" and "not shared with you".
  if (!record || !file) return fail('That resume is not available.', 404);

  await logAccess(kv, {
    at: new Date().toISOString(),
    sponsorId: session.sponsorId,
    email: session.email,
    action: 'download-resume',
    student: record.id,
  });

  const download = new URL(request.url).searchParams.get('download') === '1';
  return new Response(file.stream, {
    headers: pdfHeaders(sponsorFilename(record.name), file.size, download),
  });
}
