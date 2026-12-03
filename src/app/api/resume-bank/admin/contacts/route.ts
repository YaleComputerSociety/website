export const dynamic = 'force-dynamic';

import { getKv } from '@lib/resume-bank/backends';
import { currentAdmin, fail, json, sameOrigin } from '@lib/resume-bank/session';
import { addContact, listContacts, removeContact } from '@lib/resume-bank/store';
import { isEmail, normalizeEmail } from '@lib/resume-bank/validate';
import { readJson } from '@lib/resume-bank/views';

async function read(request: Request) {
  if (!(await currentAdmin())) return { error: fail('Board members only.', 403) };
  if (!sameOrigin(request)) return { error: fail('Bad origin.', 403) };
  const body = await readJson(request);
  const sponsorId = typeof body.sponsorId === 'string' ? body.sponsorId : '';
  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';
  if (!sponsorId || !isEmail(email))
    return { error: fail('Send a sponsorId and a valid email.', 400) };
  return { sponsorId, email };
}

/** Lets a sponsor's contact sign in: `{ sponsorId, email }`. */
export async function POST(request: Request) {
  const input = await read(request);
  if ('error' in input) return input.error;

  const kv = getKv();
  const problem = await addContact(kv, input.sponsorId, input.email);
  if (problem) return fail(problem, 400);
  return json({ contacts: (await listContacts(kv, input.sponsorId)).sort() });
}

/** Ends a contact's access at once: `{ sponsorId, email }`. */
export async function DELETE(request: Request) {
  const input = await read(request);
  if ('error' in input) return input.error;

  const kv = getKv();
  await removeContact(kv, input.sponsorId, input.email);
  return json({ contacts: (await listContacts(kv, input.sponsorId)).sort() });
}
