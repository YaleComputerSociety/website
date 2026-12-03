// Decides which reminder emails are due and sends them. A daily cron calls `runReminders`.
//
//   Monthly  goes out on the first run within MONTHLY_WINDOW_DAYS of the 1st.
//   Event    goes out once, when a sponsor's event is EVENT_REMINDER_LEAD_DAYS away or closer.
//
// Each batch is claimed in Redis before sending, so a second run the same day sends nothing.

import {
  EVENT_REMINDER_LEAD_DAYS,
  FRESH_RESUME_DAYS,
  MONTHLY_WINDOW_DAYS,
  REMINDER_TIME_ZONE,
  findSponsor,
} from './config';
import { eventReminder, monthlyReminder, type EmailMessage, type Sender } from './email';
import type { Kv } from './kv';
import { claimSend, getStudent, listEvents, listStudentNetids, releaseSend } from './store';
import { signUnsubscribeToken } from './tokens';
import type { SponsorEvent, Student } from './types';

/** Today's calendar date in New Haven, as YYYY-MM-DD. */
export function localDate(now: Date, timeZone = REMINDER_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export const isDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

/** Whole days from one YYYY-MM-DD date to another. */
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export type Plan =
  { kind: 'event'; marker: string; event: SponsorEvent } | { kind: 'monthly'; marker: string };

/** The batches due today. Event reminders come first, so they win over the monthly one. */
export function planReminders(today: string, events: SponsorEvent[]): Plan[] {
  const plans: Plan[] = [];
  for (const event of events) {
    const days = daysBetween(today, event.date);
    if (days >= 1 && days <= EVENT_REMINDER_LEAD_DAYS && findSponsor(event.sponsorId)) {
      plans.push({ kind: 'event', marker: `event:${event.id}`, event });
    }
  }
  if (Number(today.slice(8, 10)) <= MONTHLY_WINDOW_DAYS) {
    plans.push({ kind: 'monthly', marker: `monthly:${today.slice(0, 7)}` });
  }
  return plans;
}

/** Whether a student should get this batch. */
export function wantsReminder(student: Student, plan: Plan, today: string): boolean {
  // Reminders only go to an address its owner has confirmed.
  if (!student.profile || !student.profile.reminders || !student.profile.emailVerified)
    return false;
  if (plan.kind === 'monthly' && student.resume) {
    const uploaded = localDate(new Date(student.resume.uploadedAt));
    if (daysBetween(uploaded, today) < FRESH_RESUME_DAYS) return false;
  }
  return true;
}

type Options = { now: Date; baseUrl: string; secret: string };

function messageFor(student: Student, plan: Plan, { baseUrl, secret }: Options): EmailMessage {
  const token = encodeURIComponent(signUnsubscribeToken(student.netid, secret));
  const links = {
    portalUrl: `${baseUrl}/resume-bank`,
    unsubscribeUrl: `${baseUrl}/api/resume-bank/unsubscribe?t=${token}`,
    unsubscribeApiUrl: `${baseUrl}/api/resume-bank/unsubscribe?t=${token}`,
  };
  const profile = student.profile!;
  const recipient = {
    name: profile.name,
    email: profile.email,
    resumeUploadedAt: student.resume?.uploadedAt ?? null,
    sponsorNames: Object.keys(student.optIns).map((id) => findSponsor(id)?.name ?? id),
  };
  if (plan.kind === 'monthly') return monthlyReminder(recipient, links);
  return eventReminder(
    recipient,
    {
      title: plan.event.title,
      date: plan.event.date,
      sponsorName: findSponsor(plan.event.sponsorId)?.name ?? plan.event.sponsorId,
      sharedWithSponsor: Boolean(student.resume && student.optIns[plan.event.sponsorId]),
    },
    links
  );
}

export type ReminderReport = { marker: string; sent: number; skipped?: 'already-sent' }[];

export async function runReminders(
  kv: Kv,
  send: Sender,
  options: Options
): Promise<ReminderReport> {
  const today = localDate(options.now);
  const plans = planReminders(today, await listEvents(kv));
  if (plans.length === 0) return [];

  const netids = await listStudentNetids(kv);
  const students = await Promise.all(netids.map((netid) => getStudent(kv, netid)));
  const emailedThisRun = new Set<string>();
  const report: ReminderReport = [];

  for (const plan of plans) {
    if (!(await claimSend(kv, plan.marker))) {
      report.push({ marker: plan.marker, sent: 0, skipped: 'already-sent' });
      continue;
    }
    // Nobody gets two reminders from one run.
    const recipients = students.filter(
      (s) => !emailedThisRun.has(s.netid) && wantsReminder(s, plan, today)
    );
    try {
      if (recipients.length) {
        await send(
          recipients.map((s) => messageFor(s, plan, options)),
          `resume-bank/${plan.marker}`
        );
      }
    } catch (error) {
      // Let tomorrow's run (or a manual retry) try again.
      await releaseSend(kv, plan.marker);
      throw error;
    }
    recipients.forEach((s) => emailedThisRun.add(s.netid));
    report.push({ marker: plan.marker, sent: recipients.length });
  }
  return report;
}
