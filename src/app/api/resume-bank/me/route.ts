export const dynamic = 'force-dynamic';

import { getFiles, getKv } from '@lib/resume-bank/backends';
import { currentNetid, fail, json, sameOrigin } from '@lib/resume-bank/session';
import { getStudent, removeStudent, saveProfile } from '@lib/resume-bank/store';
import { validateProfile } from '@lib/resume-bank/validate';
import { readJson, studentView } from '@lib/resume-bank/views';

/** The signed-in student's profile, resume details and opt-ins. */
export async function GET() {
  const netid = await currentNetid();
  if (!netid) return fail('Sign in with your Yale NetID.', 401);
  return json(studentView(await getStudent(getKv(), netid)));
}

/** Saves the student's name, email, class year and reminder choice. */
export async function PUT(request: Request) {
  const netid = await currentNetid();
  if (!netid) return fail('Sign in with your Yale NetID.', 401);
  if (!sameOrigin(request)) return fail('Bad origin.', 403);

  const now = new Date();
  const checked = validateProfile(await readJson(request), now.getFullYear());
  if (!checked.ok) return fail(checked.error, 400);

  const kv = getKv();
  await saveProfile(kv, netid, checked.value, now);
  return json(studentView(await getStudent(kv, netid)));
}

/** Deletes everything the resume bank holds about the student. */
export async function DELETE(request: Request) {
  const netid = await currentNetid();
  if (!netid) return fail('Sign in with your Yale NetID.', 401);
  if (!sameOrigin(request)) return fail('Bad origin.', 403);

  const path = await removeStudent(getKv(), netid);
  if (path) await getFiles().remove(path);
  return json({ ok: true });
}
