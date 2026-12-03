// Email templates and the sender. Templates are pure; only `getSender` talks to Resend.

import { Resend } from 'resend';

import { CONFIRM_LINK_HOURS, LOGIN_LINK_MINUTES } from './config';
import { keepInOutbox } from './dev';

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
};

/** Sends a batch. `key` makes a retried batch safe to send again without duplicates. */
export type Sender = (messages: EmailMessage[], key: string) => Promise<void>;

const FROM = () =>
  process.env.RESUME_BANK_FROM ?? 'y/cs Resume Bank <resumes@yalecomputersociety.org>';
const REPLY_TO = 'yalecomputersociety@gmail.com';

export function getSender(): Sender {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Please define the RESEND_API_KEY environment variable');
    }
    return async (messages) => {
      for (const m of messages) {
        console.log(`[resume-bank] email to ${m.to}: ${m.subject}\n${m.text}\n`);
        keepInOutbox(m);
      }
    };
  }

  const resend = new Resend(apiKey);
  return async (messages, key) => {
    // Resend takes at most 100 emails per batch request.
    for (let i = 0; i < messages.length; i += 100) {
      const chunk = messages.slice(i, i + 100).map((m) => ({
        from: FROM(),
        to: [m.to],
        replyTo: REPLY_TO,
        subject: m.subject,
        text: m.text,
        html: m.html,
        headers: m.headers,
      }));
      const { error } = await resend.batch.send(chunk, { idempotencyKey: `${key}/${i / 100}` });
      if (error) throw new Error(`Resend: ${error.message}`);
    }
  };
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** One plain layout for every email: paragraphs, one button, a small footer. */
function layout(paragraphs: string[], button: { label: string; url: string }, footer: string[]) {
  const text = [...paragraphs, `${button.label}: ${button.url}`, '', ...footer].join('\n\n');
  const html = `<!doctype html><html><body style="margin:0;background:#f5f3ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#141414">
<div style="max-width:520px;margin:0 auto;padding:36px 24px">
<p style="margin:0 0 24px;font-size:20px;font-weight:800;letter-spacing:-0.03em">y<span style="color:#e8794f">/</span>cs</p>
${paragraphs.map((p) => `<p style="margin:0 0 16px;font-size:16px;line-height:24px">${escapeHtml(p)}</p>`).join('\n')}
<p style="margin:28px 0"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#141414;color:#f5f3ef;text-decoration:none;font-weight:700;font-size:15px;padding:14px 24px;border-radius:999px">${escapeHtml(button.label)}</a></p>
${footer.map((p) => `<p style="margin:0 0 8px;font-size:13px;line-height:19px;color:#6b665e">${escapeHtml(p)}</p>`).join('\n')}
</div></body></html>`;
  return { text, html };
}

const firstName = (name: string) => name.split(' ')[0] || 'there';

const longDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    timeZone: iso.length === 10 ? 'UTC' : 'America/New_York',
  });

const listNames = (names: string[]) =>
  names.length <= 1
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

export type ReminderStudent = {
  name: string;
  email: string;
  resumeUploadedAt: string | null;
  sponsorNames: string[];
};

type Links = { portalUrl: string; unsubscribeUrl: string; unsubscribeApiUrl: string };

const reminderHeaders = (links: Links) => ({
  'List-Unsubscribe': `<${links.unsubscribeApiUrl}>`,
  'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
});

const reminderFooter = (links: Links) => [
  "You're getting this because you signed in to the y/cs resume bank.",
  `Stop these reminders: ${links.unsubscribeUrl}`,
];

function sharingLine(student: ReminderStudent) {
  if (!student.resumeUploadedAt) return "You haven't uploaded a resume yet.";
  const updated = `Your resume was last updated on ${longDate(student.resumeUploadedAt)}`;
  return student.sponsorNames.length
    ? `${updated} and is shared with ${listNames(student.sponsorNames)}.`
    : `${updated}. It isn't shared with any sponsor right now.`;
}

export function monthlyReminder(student: ReminderStudent, links: Links): EmailMessage {
  const body = layout(
    [
      `Hi ${firstName(student.name)},`,
      sharingLine(student),
      'If you have a new role, project or course to add, it takes a minute to replace it. Sponsors always see the latest version.',
    ],
    {
      label: student.resumeUploadedAt ? 'Update my resume' : 'Upload my resume',
      url: links.portalUrl,
    },
    reminderFooter(links)
  );
  return {
    to: student.email,
    subject: 'Is your resume in the y/cs resume bank current?',
    ...body,
    headers: reminderHeaders(links),
  };
}

export function eventReminder(
  student: ReminderStudent,
  event: { title: string; date: string; sponsorName: string; sharedWithSponsor: boolean },
  links: Links
): EmailMessage {
  const when = longDate(event.date);
  const body = layout(
    [
      `Hi ${firstName(student.name)},`,
      `${event.sponsorName} is on campus on ${when} for "${event.title}".`,
      event.sharedWithSponsor
        ? `${event.sponsorName} already has your resume. ${sharingLine(student)} Now is a good time to make sure it's current.`
        : `${event.sponsorName} doesn't have your resume. If you'd like them to see it before the event, you can share it from the resume bank.`,
    ],
    { label: 'Open the resume bank', url: links.portalUrl },
    reminderFooter(links)
  );
  return {
    to: student.email,
    subject: `${event.sponsorName} is on campus ${when}. Is your resume ready?`,
    ...body,
    headers: reminderHeaders(links),
  };
}

/**
 * Goes to an address nobody has confirmed yet, so it carries no text a student typed.
 * Otherwise a name field could be used to send someone a message of the sender's choosing.
 */
export function confirmEmailMessage(to: string, url: string): EmailMessage {
  const body = layout(
    [
      'Hi,',
      'Confirm this is your email for the y/cs resume bank. Sponsors you share your resume with will see this address, and we send resume reminders to it.',
      `The link expires in ${CONFIRM_LINK_HOURS} hours.`,
    ],
    { label: 'Confirm my email', url },
    [
      "If you didn't sign in to the y/cs resume bank, you can ignore this email and nothing will be sent to you.",
    ]
  );
  return { to, subject: 'Confirm your email for the y/cs resume bank', ...body };
}

export function sponsorLoginEmail(to: string, sponsorName: string, url: string): EmailMessage {
  const body = layout(
    [
      `Here is your sign-in link for the y/cs resume bank, where ${sponsorName} can see the resumes Yale students have chosen to share with you.`,
      `The link works once and expires in ${LOGIN_LINK_MINUTES} minutes.`,
    ],
    { label: 'Sign in to the resume bank', url },
    ["If you didn't ask for this, you can ignore this email."]
  );
  return { to, subject: 'Your y/cs resume bank sign-in link', ...body };
}
