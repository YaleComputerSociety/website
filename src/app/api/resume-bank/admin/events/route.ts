export const dynamic = 'force-dynamic';

import { getKv } from '@lib/resume-bank/backends';
import { findSponsor } from '@lib/resume-bank/config';
import { isDate } from '@lib/resume-bank/reminders';
import { currentAdmin, fail, json, sameOrigin } from '@lib/resume-bank/session';
import { addEvent, listEvents, removeEvent } from '@lib/resume-bank/store';
import { readJson } from '@lib/resume-bank/views';

/** Adds a sponsor event, which schedules its reminder: `{ sponsorId, title, date: 'YYYY-MM-DD' }`. */
export async function POST(request: Request) {
  if (!(await currentAdmin())) return fail('Board members only.', 403);
  if (!sameOrigin(request)) return fail('Bad origin.', 403);

  const body = await readJson(request);
  const sponsorId = typeof body.sponsorId === 'string' ? body.sponsorId : '';
  const title =
    typeof body.title === 'string' ? body.title.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
  const date = typeof body.date === 'string' ? body.date : '';
  if (!findSponsor(sponsorId)) return fail('Unknown sponsor.', 400);
  if (!title) return fail('Give the event a title.', 400);
  if (!isDate(date)) return fail('Give the date as YYYY-MM-DD.', 400);

  const kv = getKv();
  await addEvent(kv, { sponsorId, title, date });
  return json({ events: await listEvents(kv) });
}

/** Removes an event: `{ id }`. */
export async function DELETE(request: Request) {
  if (!(await currentAdmin())) return fail('Board members only.', 403);
  if (!sameOrigin(request)) return fail('Bad origin.', 403);

  const body = await readJson(request);
  if (typeof body.id !== 'string') return fail('Send the event id.', 400);

  const kv = getKv();
  await removeEvent(kv, body.id);
  return json({ events: await listEvents(kv) });
}
