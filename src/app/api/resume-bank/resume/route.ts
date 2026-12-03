export const dynamic = 'force-dynamic';

import { getFiles, getKv } from '@lib/resume-bank/backends';
import { MAX_RESUME_BYTES } from '@lib/resume-bank/config';
import { currentNetid, fail, json, pdfHeaders, sameOrigin } from '@lib/resume-bank/session';
import { getStudent, removeResume, saveResume } from '@lib/resume-bank/store';
import { checkResume, displayFilename } from '@lib/resume-bank/validate';
import { studentView } from '@lib/resume-bank/views';

/** Shows the student their own stored resume. */
export async function GET() {
  const netid = await currentNetid();
  if (!netid) return fail('Sign in with your Yale NetID.', 401);

  const { resume } = await getStudent(getKv(), netid);
  const file = resume && (await getFiles().open(resume.path));
  if (!resume || !file) return fail('No resume uploaded.', 404);
  return new Response(file.stream, { headers: pdfHeaders(resume.filename, file.size, false) });
}

/** Uploads a resume, replacing any earlier one. Expects a form with a `file` field. */
export async function POST(request: Request) {
  const netid = await currentNetid();
  if (!netid) return fail('Sign in with your Yale NetID.', 401);
  if (!sameOrigin(request)) return fail('Bad origin.', 403);

  // Refuse oversized uploads before reading them into memory.
  if (Number(request.headers.get('content-length') ?? 0) > MAX_RESUME_BYTES + 64 * 1024) {
    return fail('Resumes must be 4 MB or smaller.', 413);
  }

  let upload: FormDataEntryValue | null;
  try {
    upload = (await request.formData()).get('file');
  } catch {
    return fail('Upload your resume as a PDF.', 400);
  }
  if (!(upload instanceof File)) return fail('Upload your resume as a PDF.', 400);

  const bytes = new Uint8Array(await upload.arrayBuffer());
  const checked = checkResume(bytes);
  if (!checked.ok) return fail(checked.error, 400);

  const kv = getKv();
  const files = getFiles();
  const path = await files.save(netid, bytes);
  const previous = await saveResume(kv, netid, {
    path,
    filename: displayFilename(upload.name),
    size: bytes.length,
    uploadedAt: new Date().toISOString(),
  });
  // The record already points at the new file, so a failed cleanup only leaves an orphan.
  if (previous) await files.remove(previous).catch((error) => console.error(error));

  return json(studentView(await getStudent(kv, netid)));
}

/** Removes the resume. Every sponsor opt-in ends with it. */
export async function DELETE(request: Request) {
  const netid = await currentNetid();
  if (!netid) return fail('Sign in with your Yale NetID.', 401);
  if (!sameOrigin(request)) return fail('Bad origin.', 403);

  const kv = getKv();
  const path = await removeResume(kv, netid);
  if (path) await getFiles().remove(path);
  return json(studentView(await getStudent(kv, netid)));
}
