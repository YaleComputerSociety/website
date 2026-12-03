// Everything the resume bank reads and writes in Redis.
//
// Keys
//   rb:students                    set of NetIDs that have used the portal
//   rb:student:{netid}:profile     JSON Profile
//   rb:student:{netid}:resume      JSON ResumeMeta
//   rb:student:{netid}:optins      hash sponsorId -> ISO opt-in time (the consent record)
//   rb:student:{netid}:pub         the student's public id
//   rb:pub:{publicId}              NetID for a public id
//   rb:optin:{sponsorId}           set of NetIDs opted in to that sponsor
//   rb:contacts:{sponsorId}        set of sponsor contact emails allowed to sign in
//   rb:contact:{email}             sponsorId for a contact email
//   rb:login:{tokenHash}           JSON SponsorSession, expires with the sign-in link
//   rb:rate:{bucket}               counters for rate limits
//   rb:events                      JSON SponsorEvent[]
//   rb:sent:{marker}               set once a reminder batch has gone out
//   rb:log                         newest-first list of sponsor access entries

import { randomUUID } from 'node:crypto';

import { RESUME_SPONSORS, findSponsor } from './config';
import type { Kv } from './kv';
import type {
  AccessLogEntry,
  OptIns,
  Profile,
  ResumeMeta,
  SponsorEvent,
  SponsorSession,
  Student,
} from './types';
import type { ProfileInput } from './validate';

const k = {
  students: 'rb:students',
  profile: (netid: string) => `rb:student:${netid}:profile`,
  resume: (netid: string) => `rb:student:${netid}:resume`,
  optIns: (netid: string) => `rb:student:${netid}:optins`,
  pubOf: (netid: string) => `rb:student:${netid}:pub`,
  pub: (publicId: string) => `rb:pub:${publicId}`,
  optedIn: (sponsorId: string) => `rb:optin:${sponsorId}`,
  contacts: (sponsorId: string) => `rb:contacts:${sponsorId}`,
  contact: (email: string) => `rb:contact:${email}`,
  login: (hash: string) => `rb:login:${hash}`,
  rate: (bucket: string) => `rb:rate:${bucket}`,
  events: 'rb:events',
  sent: (marker: string) => `rb:sent:${marker}`,
  log: 'rb:log',
};

const parse = <T>(json: string | null): T | null => (json ? (JSON.parse(json) as T) : null);

/** Only sponsors still in the config count, so removing one ends its access everywhere. */
const liveOptIns = (raw: Record<string, string>): OptIns =>
  Object.fromEntries(Object.entries(raw).filter(([id]) => findSponsor(id)));

// Students

async function publicIdFor(kv: Kv, netid: string): Promise<string> {
  const existing = await kv.get(k.pubOf(netid));
  if (existing) return existing;
  const publicId = randomUUID();
  // Two first visits at once must agree on one id.
  const won = await kv.set(k.pubOf(netid), publicId, { onlyIfAbsent: true });
  const id = won ? publicId : ((await kv.get(k.pubOf(netid))) ?? publicId);
  await kv.set(k.pub(id), netid);
  return id;
}

export async function getStudent(kv: Kv, netid: string): Promise<Student> {
  const [profile, resume, optIns, publicId] = await Promise.all([
    kv.get(k.profile(netid)),
    kv.get(k.resume(netid)),
    kv.hGetAll(k.optIns(netid)),
    publicIdFor(kv, netid),
  ]);
  return {
    netid,
    publicId,
    profile: parse<Profile>(profile),
    resume: parse<ResumeMeta>(resume),
    optIns: liveOptIns(optIns),
  };
}

export async function saveProfile(
  kv: Kv,
  netid: string,
  input: ProfileInput,
  now: Date
): Promise<Profile> {
  const existing = parse<Profile>(await kv.get(k.profile(netid)));
  const profile: Profile = {
    ...input,
    // A new address has to be confirmed again before it is used for anything.
    emailVerified: existing?.email === input.email && existing.emailVerified === true,
    createdAt: existing?.createdAt ?? now.toISOString(),
    updatedAt: now.toISOString(),
  };
  await kv.set(k.profile(netid), JSON.stringify(profile));
  await kv.sAdd(k.students, netid);
  return profile;
}

/** Marks the address confirmed, as long as it is still the one on the profile. */
export async function confirmEmail(kv: Kv, netid: string, email: string): Promise<boolean> {
  const profile = parse<Profile>(await kv.get(k.profile(netid)));
  if (!profile || profile.email !== email) return false;
  await kv.set(k.profile(netid), JSON.stringify({ ...profile, emailVerified: true }));
  return true;
}

export async function setReminders(kv: Kv, netid: string, on: boolean): Promise<boolean> {
  const profile = parse<Profile>(await kv.get(k.profile(netid)));
  if (!profile) return false;
  await kv.set(k.profile(netid), JSON.stringify({ ...profile, reminders: on }));
  return true;
}

/** Records the new resume and returns the old one's storage path, for the caller to delete. */
export async function saveResume(kv: Kv, netid: string, meta: ResumeMeta): Promise<string | null> {
  const previous = parse<ResumeMeta>(await kv.get(k.resume(netid)));
  await kv.set(k.resume(netid), JSON.stringify(meta));
  await kv.sAdd(k.students, netid);
  return previous && previous.path !== meta.path ? previous.path : null;
}

export type OptInResult = { ok: true; optIns: OptIns } | { ok: false; error: string };

export async function setOptIn(
  kv: Kv,
  netid: string,
  sponsorId: string,
  optedIn: boolean,
  now: Date
): Promise<OptInResult> {
  if (!findSponsor(sponsorId)) return { ok: false, error: 'Unknown sponsor.' };

  if (optedIn) {
    const [profile, resume] = await Promise.all([
      kv.get(k.profile(netid)),
      kv.get(k.resume(netid)),
    ]);
    if (!resume) return { ok: false, error: 'Upload a resume before sharing it.' };
    if (!profile) return { ok: false, error: 'Add your name and email before sharing.' };
    // The choice is recorded even while the email is unconfirmed. A sponsor still sees nothing
    // until it is confirmed, because sharedRecord checks that on every read.
    // Keep the original consent time if they were already opted in.
    if (!(await kv.hGet(k.optIns(netid), sponsorId))) {
      await kv.hSet(k.optIns(netid), sponsorId, now.toISOString());
    }
    await kv.sAdd(k.optedIn(sponsorId), netid);
  } else {
    // The sponsor loses access first, so a failure halfway never leaves a resume shared.
    await kv.sRem(k.optedIn(sponsorId), netid);
    await kv.hDel(k.optIns(netid), sponsorId);
  }
  return { ok: true, optIns: liveOptIns(await kv.hGetAll(k.optIns(netid))) };
}

async function clearOptIns(kv: Kv, netid: string) {
  const all = await kv.hGetAll(k.optIns(netid));
  const sponsorIds = Array.from(
    new Set([...Object.keys(all), ...RESUME_SPONSORS.map((s) => s.id)])
  );
  for (const sponsorId of sponsorIds) await kv.sRem(k.optedIn(sponsorId), netid);
  await kv.del(k.optIns(netid));
}

/** Removes the resume and every opt-in. Returns the storage path to delete. */
export async function removeResume(kv: Kv, netid: string): Promise<string | null> {
  await clearOptIns(kv, netid);
  const resume = parse<ResumeMeta>(await kv.get(k.resume(netid)));
  await kv.del(k.resume(netid));
  return resume?.path ?? null;
}

/** Removes everything the bank holds about a student. Returns the storage path to delete. */
export async function removeStudent(kv: Kv, netid: string): Promise<string | null> {
  const path = await removeResume(kv, netid);
  const publicId = await kv.get(k.pubOf(netid));
  await kv.del(k.profile(netid), k.pubOf(netid), ...(publicId ? [k.pub(publicId)] : []));
  await kv.sRem(k.students, netid);
  return path;
}

export const listStudentNetids = (kv: Kv) => kv.sMembers(k.students);

// What a sponsor may see

export type SharedStudent = {
  id: string;
  name: string;
  email: string;
  classYear: number;
  major: string;
  resumeUpdatedAt: string;
  optedInAt: string;
};

type SharedRecord = SharedStudent & { netid: string; resume: ResumeMeta };

/**
 * A student counts as shared with a sponsor only when the sponsor's set and the student's
 * own consent record agree, a resume exists, and the profile's email is confirmed.
 */
async function sharedRecord(
  kv: Kv,
  sponsorId: string,
  netid: string
): Promise<SharedRecord | null> {
  const [inSet, optedInAt, profileJson, resumeJson] = await Promise.all([
    kv.sIsMember(k.optedIn(sponsorId), netid),
    kv.hGet(k.optIns(netid), sponsorId),
    kv.get(k.profile(netid)),
    kv.get(k.resume(netid)),
  ]);
  const profile = parse<Profile>(profileJson);
  const resume = parse<ResumeMeta>(resumeJson);
  if (!inSet || !optedInAt || !profile || !resume) return null;
  // Sponsors only ever get an address its owner has confirmed.
  if (!profile.emailVerified) return null;
  return {
    netid,
    resume,
    id: await publicIdFor(kv, netid),
    name: profile.name,
    email: profile.email,
    classYear: profile.classYear,
    major: profile.major,
    resumeUpdatedAt: resume.uploadedAt,
    optedInAt,
  };
}

export async function listSharedWith(kv: Kv, sponsorId: string): Promise<SharedRecord[]> {
  if (!findSponsor(sponsorId)) return [];
  const netids = await kv.sMembers(k.optedIn(sponsorId));
  const records = await Promise.all(netids.map((netid) => sharedRecord(kv, sponsorId, netid)));
  return records
    .filter((r): r is SharedRecord => r !== null)
    .sort((a, b) => a.classYear - b.classYear || a.name.localeCompare(b.name));
}

export async function getSharedByPublicId(
  kv: Kv,
  sponsorId: string,
  publicId: string
): Promise<SharedRecord | null> {
  if (!findSponsor(sponsorId)) return null;
  const netid = await kv.get(k.pub(publicId));
  return netid ? sharedRecord(kv, sponsorId, netid) : null;
}

export const toSharedStudent = (record: SharedRecord): SharedStudent => ({
  id: record.id,
  name: record.name,
  email: record.email,
  classYear: record.classYear,
  major: record.major,
  resumeUpdatedAt: record.resumeUpdatedAt,
  optedInAt: record.optedInAt,
});

/** How many students the sponsor can see right now, so unconfirmed emails don't count. */
export async function countSharedWith(kv: Kv, sponsorId: string): Promise<number> {
  return (await listSharedWith(kv, sponsorId)).length;
}

// Sponsor contacts and sign-in

export async function addContact(kv: Kv, sponsorId: string, email: string): Promise<string | null> {
  if (!findSponsor(sponsorId)) return 'Unknown sponsor.';
  const owner = await kv.get(k.contact(email));
  if (owner && owner !== sponsorId) {
    return `That address already signs in for ${findSponsor(owner)?.name ?? 'another sponsor'}.`;
  }
  await kv.set(k.contact(email), sponsorId);
  await kv.sAdd(k.contacts(sponsorId), email);
  return null;
}

export async function removeContact(kv: Kv, sponsorId: string, email: string): Promise<void> {
  await kv.sRem(k.contacts(sponsorId), email);
  if ((await kv.get(k.contact(email))) === sponsorId) await kv.del(k.contact(email));
}

export const listContacts = (kv: Kv, sponsorId: string) => kv.sMembers(k.contacts(sponsorId));

/** The sponsor an email may sign in for, or null. Checked on every sponsor request. */
export async function sponsorForContact(kv: Kv, email: string): Promise<string | null> {
  const sponsorId = await kv.get(k.contact(email));
  if (!sponsorId || !findSponsor(sponsorId)) return null;
  return (await kv.sIsMember(k.contacts(sponsorId), email)) ? sponsorId : null;
}

export async function saveLoginToken(
  kv: Kv,
  tokenHash: string,
  session: SponsorSession,
  ttlSeconds: number
): Promise<void> {
  await kv.set(k.login(tokenHash), JSON.stringify(session), { ttlSeconds });
}

/** A sign-in link works once. */
export async function redeemLoginToken(kv: Kv, tokenHash: string): Promise<SponsorSession | null> {
  return parse<SponsorSession>(await kv.getDel(k.login(tokenHash)));
}

/** True while the caller is within `limit` attempts for this bucket in the window. */
export async function withinRateLimit(
  kv: Kv,
  bucket: string,
  limit: number,
  windowSeconds: number
): Promise<boolean> {
  return (await kv.incr(k.rate(bucket), windowSeconds)) <= limit;
}

// Events and reminders

export async function listEvents(kv: Kv): Promise<SponsorEvent[]> {
  return parse<SponsorEvent[]>(await kv.get(k.events)) ?? [];
}

export async function addEvent(kv: Kv, event: Omit<SponsorEvent, 'id'>): Promise<SponsorEvent> {
  const saved = { ...event, id: randomUUID() };
  const events = [...(await listEvents(kv)), saved].sort((a, b) => a.date.localeCompare(b.date));
  await kv.set(k.events, JSON.stringify(events));
  return saved;
}

export async function removeEvent(kv: Kv, id: string): Promise<void> {
  const events = (await listEvents(kv)).filter((e) => e.id !== id);
  await kv.set(k.events, JSON.stringify(events));
}

/** Claims a reminder batch. False means another run already sent it. */
export const claimSend = (kv: Kv, marker: string) =>
  kv.set(k.sent(marker), new Date().toISOString(), {
    onlyIfAbsent: true,
    ttlSeconds: 60 * 60 * 24 * 120,
  });

export const releaseSend = (kv: Kv, marker: string) => kv.del(k.sent(marker));

// Access log

export const logAccess = (kv: Kv, entry: AccessLogEntry) =>
  kv.lPushTrim(k.log, JSON.stringify(entry), 5000);

export async function recentAccess(kv: Kv, count = 100): Promise<AccessLogEntry[]> {
  return (await kv.lRange(k.log, 0, count - 1)).map((json) => JSON.parse(json) as AccessLogEntry);
}
