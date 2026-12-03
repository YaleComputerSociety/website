export const dynamic = 'force-dynamic';

import { getFiles, getKv } from '@lib/resume-bank/backends';
import {
  CONFIRM_EMAILS_PER_ADDRESS,
  CONFIRM_EMAILS_PER_HOUR,
  baseUrl,
} from '@lib/resume-bank/config';
import { confirmEmailMessage, getSender } from '@lib/resume-bank/email';
import { currentNetid, fail, json, jwtSecret, sameOrigin } from '@lib/resume-bank/session';
import { getStudent, removeStudent, saveProfile, withinRateLimit } from '@lib/resume-bank/store';
import { signEmailToken } from '@lib/resume-bank/tokens';
import { validateProfile } from '@lib/resume-bank/validate';
import { readJson, studentView } from '@lib/resume-bank/views';

/** The signed-in student's profile, resume details and opt-ins. */
export async function GET() {
  const netid = await currentNetid();
  if (!netid) return fail('Sign in with your Yale NetID.', 401);
  return json(studentView(await getStudent(getKv(), netid)));
}

/**
 * Saves the student's name, email, class year and reminder choice. A new or still
 * unconfirmed email gets a confirmation link; saving again resends it.
 */
export async function PUT(request: Request) {
  const netid = await currentNetid();
  if (!netid) return fail('Sign in with your Yale NetID.', 401);
  if (!sameOrigin(request)) return fail('Bad origin.', 403);

  const now = new Date();
  const checked = validateProfile(await readJson(request), now.getFullYear());
  if (!checked.ok) return fail(checked.error, 400);

  const kv = getKv();
  const profile = await saveProfile(kv, netid, checked.value, now);

  let confirmationSent = false;
  if (!profile.emailVerified) {
    // Limited per student and per destination, so the portal can't be used to flood an inbox.
    const allowed =
      (await withinRateLimit(kv, `confirm:${netid}`, CONFIRM_EMAILS_PER_HOUR, 3600)) &&
      (await withinRateLimit(kv, `confirm-to:${profile.email}`, CONFIRM_EMAILS_PER_ADDRESS, 3600));
    if (allowed) {
      const token = encodeURIComponent(signEmailToken(netid, profile.email, jwtSecret()));
      const url = `${baseUrl()}/api/resume-bank/confirm-email?t=${token}`;
      await getSender()(
        [confirmEmailMessage(profile.email, url)],
        `resume-bank/confirm/${netid}/${now.getTime()}`
      );
      confirmationSent = true;
    }
  }

  return json({ ...studentView(await getStudent(kv, netid)), confirmationSent });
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
