// Run with `npm test`. Covers the rules that decide who can see a resume and who gets emailed.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import jwt from 'jsonwebtoken';

import { bookFilenames, studentsCsv } from './book';
import { confirmEmailMessage, type EmailMessage } from './email';
import { memoryKv, type Kv } from './kv';
import { planReminders, runReminders, wantsReminder, localDate } from './reminders';
import {
  addContact,
  addEvent,
  confirmEmail,
  countSharedWith,
  getSharedByPublicId,
  getStudent,
  listSharedWith,
  redeemLoginToken,
  removeContact,
  removeResume,
  removeStudent,
  saveLoginToken,
  saveProfile,
  saveResume,
  setOptIn,
  setReminders,
  sponsorForContact,
  withinRateLimit,
} from './store';
import {
  hashLoginToken,
  newLoginToken,
  readEmailToken,
  readSponsorToken,
  readStudentToken,
  readUnsubscribeToken,
  signEmailToken,
  signSponsorToken,
  signUnsubscribeToken,
} from './tokens';
import {
  checkResume,
  csvCell,
  displayFilename,
  sponsorFilename,
  validateProfile,
} from './validate';

const SECRET = 'test-secret';
const NOW = new Date('2026-12-02T15:00:00Z');
const profile = (name: string, email: string) => ({
  name,
  email,
  classYear: 2028,
  major: 'Computer Science',
  reminders: true,
});
const resume = (path: string, uploadedAt = '2026-10-01T12:00:00Z') => ({
  path,
  filename: 'resume.pdf',
  size: 1000,
  uploadedAt,
});

async function student(kv: Kv, netid: string, name: string, withResume = true) {
  await saveProfile(kv, netid, profile(name, `${netid}@yale.edu`), NOW);
  await confirmEmail(kv, netid, `${netid}@yale.edu`);
  if (withResume) await saveResume(kv, netid, resume(`${netid}/a.pdf`));
}

// Files and profiles

test('a resume must be a PDF of 4 MB or less', () => {
  const pdf = new TextEncoder().encode('%PDF-1.7 rest of file');
  assert.equal(checkResume(pdf).ok, true);
  assert.equal(checkResume(new TextEncoder().encode('<html>not a pdf')).ok, false);
  assert.equal(checkResume(new Uint8Array(0)).ok, false);
  const tooBig = new Uint8Array(4 * 1024 * 1024 + 1);
  tooBig.set(pdf);
  assert.equal(checkResume(tooBig).ok, false);
});

test('profiles are cleaned and checked', () => {
  const good = validateProfile(
    { name: '  Maya   Okafor ', email: 'Maya.Okafor@Yale.edu', classYear: '2028', major: 'CS' },
    2026
  );
  assert.deepEqual(good, {
    ok: true,
    value: {
      name: 'Maya Okafor',
      email: 'maya.okafor@yale.edu',
      classYear: 2028,
      major: 'CS',
      reminders: true,
    },
  });
  assert.equal(validateProfile({ name: 'M', email: 'a@b.co', classYear: 2028 }, 2026).ok, false);
  assert.equal(validateProfile({ name: 'Maya', email: 'nope', classYear: 2028 }, 2026).ok, false);
  assert.equal(validateProfile({ name: 'Maya', email: 'a@b.co', classYear: 1990 }, 2026).ok, false);
});

test('file names are safe to show and to download', () => {
  assert.equal(displayFilename('C:\\Users\\maya\\My "Resume".pdf'), 'My Resume.pdf');
  assert.equal(displayFilename('../../etc/passwd'), 'passwd.pdf');
  assert.equal(sponsorFilename('Maya Okafor'), 'Okafor_Maya_Resume.pdf');
  assert.equal(sponsorFilename('José Ángel García'), 'Garcia_Jose_Angel_Resume.pdf');
  assert.equal(sponsorFilename('../x'), 'x_Resume.pdf');
  assert.deepEqual(bookFilenames(['Sam Lee', 'Sam Lee', 'Ana Ruiz']), [
    'Lee_Sam_Resume.pdf',
    'Lee_Sam_Resume (2).pdf',
    'Ruiz_Ana_Resume.pdf',
  ]);
});

test('CSV cells cannot run as spreadsheet formulas', () => {
  assert.equal(csvCell('=HYPERLINK("http://x")'), '"\'=HYPERLINK(""http://x"")"');
  assert.equal(csvCell('Okafor, Maya'), '"Okafor, Maya"');
});

// Consent

test('choosing a sponsor needs a resume and a profile first', async () => {
  const kv = memoryKv();
  assert.equal((await setOptIn(kv, 'mo482', 'citadel', true, NOW)).ok, false);
  await saveResume(kv, 'mo482', resume('mo482/a.pdf'));
  assert.equal((await setOptIn(kv, 'mo482', 'citadel', true, NOW)).ok, false);
  await saveProfile(kv, 'mo482', profile('Maya Okafor', 'maya@yale.edu'), NOW);
  assert.equal((await setOptIn(kv, 'mo482', 'citadel', true, NOW)).ok, true);
  assert.equal((await setOptIn(kv, 'mo482', 'not-a-sponsor', true, NOW)).ok, false);
});

test('a choice made before the email is confirmed reaches the sponsor only afterwards', async () => {
  const kv = memoryKv();
  await saveResume(kv, 'mo482', resume('mo482/a.pdf'));
  await saveProfile(kv, 'mo482', profile('Maya Okafor', 'maya@yale.edu'), NOW);
  await setOptIn(kv, 'mo482', 'citadel', true, NOW);
  assert.equal((await listSharedWith(kv, 'citadel')).length, 0);
  assert.equal(await countSharedWith(kv, 'citadel'), 0);
  assert.equal(await confirmEmail(kv, 'mo482', 'someone.else@yale.edu'), false);
  assert.equal((await listSharedWith(kv, 'citadel')).length, 0);
  assert.equal(await confirmEmail(kv, 'mo482', 'maya@yale.edu'), true);
  assert.equal((await listSharedWith(kv, 'citadel')).length, 1);
  assert.equal(await countSharedWith(kv, 'citadel'), 1);
});

test('a sponsor sees only the students who opted in to that sponsor', async () => {
  const kv = memoryKv();
  await student(kv, 'mo482', 'Maya Okafor');
  await student(kv, 'jl77', 'Jun Li');
  await setOptIn(kv, 'mo482', 'citadel', true, NOW);
  await setOptIn(kv, 'jl77', 'hrt', true, NOW);

  const citadel = await listSharedWith(kv, 'citadel');
  assert.deepEqual(
    citadel.map((s) => s.name),
    ['Maya Okafor']
  );
  assert.equal(citadel[0].optedInAt, NOW.toISOString());

  const maya = await getStudent(kv, 'mo482');
  assert.ok(await getSharedByPublicId(kv, 'citadel', maya.publicId));
  assert.equal(await getSharedByPublicId(kv, 'hrt', maya.publicId), null);
  assert.equal(await getSharedByPublicId(kv, 'citadel', 'made-up-id'), null);
});

test('opting out, removing the resume or deleting the account ends access', async () => {
  const kv = memoryKv();
  await student(kv, 'mo482', 'Maya Okafor');
  const { publicId } = await getStudent(kv, 'mo482');

  await setOptIn(kv, 'mo482', 'citadel', true, NOW);
  await setOptIn(kv, 'mo482', 'citadel', false, NOW);
  assert.equal((await listSharedWith(kv, 'citadel')).length, 0);

  await setOptIn(kv, 'mo482', 'citadel', true, NOW);
  await setOptIn(kv, 'mo482', 'qnx', true, NOW);
  assert.equal(await removeResume(kv, 'mo482'), 'mo482/a.pdf');
  assert.equal((await listSharedWith(kv, 'citadel')).length, 0);
  assert.equal((await listSharedWith(kv, 'qnx')).length, 0);
  assert.deepEqual((await getStudent(kv, 'mo482')).optIns, {});

  await saveResume(kv, 'mo482', resume('mo482/b.pdf'));
  await setOptIn(kv, 'mo482', 'citadel', true, NOW);
  assert.equal(await removeStudent(kv, 'mo482'), 'mo482/b.pdf');
  assert.equal(await getSharedByPublicId(kv, 'citadel', publicId), null);
  assert.equal((await getStudent(kv, 'mo482')).profile, null);
});

test('replacing a resume keeps opt-ins and returns the old file to delete', async () => {
  const kv = memoryKv();
  await student(kv, 'mo482', 'Maya Okafor');
  await setOptIn(kv, 'mo482', 'citadel', true, NOW);
  assert.equal(await saveResume(kv, 'mo482', resume('mo482/new.pdf')), 'mo482/a.pdf');
  const [shared] = await listSharedWith(kv, 'citadel');
  assert.equal(shared.resume.path, 'mo482/new.pdf');
});

test('changing the email hides the student from sponsors until it is confirmed', async () => {
  const kv = memoryKv();
  await student(kv, 'mo482', 'Maya Okafor');
  await setOptIn(kv, 'mo482', 'citadel', true, NOW);
  assert.equal((await listSharedWith(kv, 'citadel')).length, 1);

  // Saving the same address keeps it confirmed.
  await saveProfile(kv, 'mo482', profile('Maya Okafor', 'mo482@yale.edu'), NOW);
  assert.equal((await listSharedWith(kv, 'citadel')).length, 1);

  await saveProfile(kv, 'mo482', profile('Maya Okafor', 'victim@example.com'), NOW);
  assert.equal((await getStudent(kv, 'mo482')).profile?.emailVerified, false);
  assert.equal((await listSharedWith(kv, 'citadel')).length, 0);
  // A link for the old address no longer works.
  assert.equal(await confirmEmail(kv, 'mo482', 'mo482@yale.edu'), false);

  await confirmEmail(kv, 'mo482', 'victim@example.com');
  const [shared] = await listSharedWith(kv, 'citadel');
  assert.equal(shared.email, 'victim@example.com');
});

test('the confirmation email carries nothing a student typed', () => {
  const message = confirmEmailMessage('victim@example.com', 'https://example.test/confirm?t=abc');
  assert.equal(message.to, 'victim@example.com');
  assert.match(message.text, /^Hi,\n/);
  assert.match(message.text, /https:\/\/example\.test\/confirm\?t=abc/);
});

// Sponsor sign-in

test('only listed contacts can sign in, and removal ends it', async () => {
  const kv = memoryKv();
  assert.equal(await addContact(kv, 'citadel', 'rec@citadel.com'), null);
  assert.equal(await sponsorForContact(kv, 'rec@citadel.com'), 'citadel');
  assert.equal(await sponsorForContact(kv, 'someone@else.com'), null);
  assert.match((await addContact(kv, 'hrt', 'rec@citadel.com')) ?? '', /Citadel/);
  await removeContact(kv, 'citadel', 'rec@citadel.com');
  assert.equal(await sponsorForContact(kv, 'rec@citadel.com'), null);
});

test('a sign-in link works once and then expires', async () => {
  let clock = 0;
  const kv = memoryKv(() => clock);
  const token = newLoginToken();
  const session = { sponsorId: 'citadel', email: 'rec@citadel.com' };

  await saveLoginToken(kv, hashLoginToken(token), session, 900);
  assert.equal(await redeemLoginToken(kv, hashLoginToken('wrong')), null);
  assert.deepEqual(await redeemLoginToken(kv, hashLoginToken(token)), session);
  assert.equal(await redeemLoginToken(kv, hashLoginToken(token)), null);

  await saveLoginToken(kv, hashLoginToken(token), session, 900);
  clock = 901_000;
  assert.equal(await redeemLoginToken(kv, hashLoginToken(token)), null);
});

test('rate limits count per bucket and reset after the window', async () => {
  let clock = 0;
  const kv = memoryKv(() => clock);
  assert.equal(await withinRateLimit(kv, 'a', 2, 60), true);
  assert.equal(await withinRateLimit(kv, 'a', 2, 60), true);
  assert.equal(await withinRateLimit(kv, 'a', 2, 60), false);
  assert.equal(await withinRateLimit(kv, 'b', 2, 60), true);
  clock = 61_000;
  assert.equal(await withinRateLimit(kv, 'a', 2, 60), true);
});

test('one kind of token never passes for another', () => {
  const studentToken = jwt.sign({ netid: 'mo482' }, SECRET);
  const sponsorToken = signSponsorToken({ sponsorId: 'citadel', email: 'r@c.com' }, SECRET);
  const unsubToken = signUnsubscribeToken('mo482', SECRET);

  assert.equal(readStudentToken(studentToken, SECRET), 'mo482');
  assert.equal(readStudentToken(sponsorToken, SECRET), null);
  assert.equal(readStudentToken(unsubToken, SECRET), null);
  assert.equal(readStudentToken(studentToken, 'other-secret'), null);

  assert.deepEqual(readSponsorToken(sponsorToken, SECRET), {
    sponsorId: 'citadel',
    email: 'r@c.com',
  });
  assert.equal(readSponsorToken(studentToken, SECRET), null);
  assert.equal(readSponsorToken(unsubToken, SECRET), null);

  assert.equal(readUnsubscribeToken(unsubToken, SECRET), 'mo482');
  assert.equal(readUnsubscribeToken(studentToken, SECRET), null);

  const emailToken = signEmailToken('mo482', 'maya@yale.edu', SECRET);
  assert.deepEqual(readEmailToken(emailToken, SECRET), { netid: 'mo482', email: 'maya@yale.edu' });
  assert.equal(readEmailToken(unsubToken, SECRET), null);
  assert.equal(readStudentToken(emailToken, SECRET), null);
  assert.equal(readUnsubscribeToken(emailToken, SECRET), null);
});

// Reminders

const event = (id: string, date: string, sponsorId = 'jane-street') => ({
  id,
  sponsorId,
  title: 'Tech talk',
  date,
});

test('the monthly reminder is due in the first days of a month', () => {
  assert.deepEqual(planReminders('2026-12-01', []), [
    { kind: 'monthly', marker: 'monthly:2026-12' },
  ]);
  assert.equal(planReminders('2026-12-05', []).length, 1);
  assert.equal(planReminders('2026-12-06', []).length, 0);
});

test('an event reminder is due one to three days before the event', () => {
  const due = (today: string) =>
    planReminders(today, [event('e1', '2026-12-09')]).filter((p) => p.kind === 'event').length;
  assert.equal(due('2026-12-05'), 0);
  assert.equal(due('2026-12-06'), 1);
  assert.equal(due('2026-12-08'), 1);
  assert.equal(due('2026-12-09'), 0);
  assert.equal(planReminders('2026-12-08', [event('e2', '2026-12-09', 'gone')]).length, 0);
});

test('dates are read in New Haven time', () => {
  assert.equal(localDate(new Date('2026-12-01T03:30:00Z')), '2026-11-30');
  assert.equal(localDate(new Date('2026-12-01T05:30:00Z')), '2026-12-01');
});

test('reminders skip unsubscribed students, unconfirmed emails and fresh resumes', async () => {
  const kv = memoryKv();
  await student(kv, 'old1', 'Old Resume');
  await student(kv, 'new1', 'New Resume', false);
  await saveResume(kv, 'new1', resume('new1/a.pdf', '2026-11-28T12:00:00Z'));
  await student(kv, 'off1', 'Reminders Off');
  await setReminders(kv, 'off1', false);
  await saveProfile(kv, 'unc1', profile('Not Confirmed', 'someone@example.com'), NOW);
  await saveResume(kv, 'unc1', resume('unc1/a.pdf'));

  const monthly = { kind: 'monthly', marker: 'm' } as const;
  const talk = { kind: 'event', marker: 'e', event: event('e1', '2026-12-04') } as const;
  const wants = async (netid: string, plan: typeof monthly | typeof talk) =>
    wantsReminder(await getStudent(kv, netid), plan, '2026-12-02');

  assert.equal(await wants('old1', monthly), true);
  assert.equal(await wants('new1', monthly), false);
  assert.equal(await wants('new1', talk), true);
  assert.equal(await wants('off1', monthly), false);
  assert.equal(await wants('off1', talk), false);
  assert.equal(await wants('unc1', monthly), false);
  assert.equal(await wants('unc1', talk), false);
});

test('a run sends each batch once and never emails a student twice', async () => {
  const kv = memoryKv();
  await student(kv, 'mo482', 'Maya Okafor');
  await student(kv, 'jl77', 'Jun Li');
  await setOptIn(kv, 'mo482', 'jane-street', true, NOW);
  await addEvent(kv, { sponsorId: 'jane-street', title: 'Tech talk', date: '2026-12-04' });

  const sent: EmailMessage[] = [];
  const send = async (messages: EmailMessage[]) => void sent.push(...messages);
  const options = { now: NOW, baseUrl: 'https://example.test', secret: SECRET };

  // Dec 2: the event is two days out and the monthly window is open.
  const first = await runReminders(kv, send, options);
  assert.deepEqual(
    first.map((r) => r.sent),
    [2, 0]
  );
  assert.equal(sent.length, 2);
  const maya = sent.find((m) => m.to === 'mo482@yale.edu')!;
  const jun = sent.find((m) => m.to === 'jl77@yale.edu')!;
  assert.match(maya.text, /Jane Street already has your resume/);
  assert.match(jun.text, /doesn't have your resume/);
  assert.match(maya.headers!['List-Unsubscribe'], /api\/resume-bank\/unsubscribe\?t=/);

  const second = await runReminders(kv, send, options);
  assert.ok(second.every((r) => r.skipped === 'already-sent'));
  assert.equal(sent.length, 2);
});

test('a failed send can be retried', async () => {
  const kv = memoryKv();
  await student(kv, 'mo482', 'Maya Okafor');
  const options = {
    now: new Date('2026-12-01T15:00:00Z'),
    baseUrl: 'https://x.test',
    secret: SECRET,
  };

  await assert.rejects(
    runReminders(
      kv,
      async () => {
        throw new Error('mail is down');
      },
      options
    )
  );
  const sent: EmailMessage[] = [];
  const report = await runReminders(kv, async (m) => void sent.push(...m), options);
  assert.equal(report[0].sent, 1);
  assert.equal(sent.length, 1);
});

test('the sponsor CSV lists who shared, with the matching file name', async () => {
  const kv = memoryKv();
  await student(kv, 'mo482', 'Maya Okafor');
  await setOptIn(kv, 'mo482', 'citadel', true, NOW);
  const csv = studentsCsv(await listSharedWith(kv, 'citadel'));
  assert.match(
    csv,
    /"Maya Okafor","mo482@yale.edu","2028","Computer Science","Okafor_Maya_Resume.pdf"/
  );
});
