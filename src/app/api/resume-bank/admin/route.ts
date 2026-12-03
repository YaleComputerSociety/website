export const dynamic = 'force-dynamic';

import { getKv } from '@lib/resume-bank/backends';
import { RESUME_SPONSORS } from '@lib/resume-bank/config';
import { currentAdmin, fail, json } from '@lib/resume-bank/session';
import {
  countSharedWith,
  listContacts,
  listEvents,
  listStudentNetids,
  recentAccess,
} from '@lib/resume-bank/store';

/** Board overview: totals, each sponsor's contacts and count, events, and recent sponsor activity. */
export async function GET() {
  if (!(await currentAdmin())) return fail('Board members only.', 403);

  const kv = getKv();
  const [students, events, log, sponsors] = await Promise.all([
    listStudentNetids(kv),
    listEvents(kv),
    recentAccess(kv, 100),
    Promise.all(
      RESUME_SPONSORS.map(async (sponsor) => ({
        ...sponsor,
        shared: await countSharedWith(kv, sponsor.id),
        contacts: (await listContacts(kv, sponsor.id)).sort(),
      }))
    ),
  ]);

  return json({ students: students.length, sponsors, events, log });
}
