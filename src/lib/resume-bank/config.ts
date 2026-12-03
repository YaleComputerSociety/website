// Settings for the resume bank. Edit the sponsor list here when sponsors change.

export type ResumeSponsor = {
  /** Stable id used in storage and URLs. Never rename one that has opt-ins. */
  id: string;
  /** Must match the sponsor's `name` in `SPONSORS` (content/site.ts), which holds its logo. */
  name: string;
};

/** Sponsors a student can share a resume with. Removing one hides it and ends its access. */
export const RESUME_SPONSORS: ResumeSponsor[] = [
  { id: 'citadel', name: 'Citadel' },
  { id: 'hrt', name: 'Hudson River Trading' },
  { id: 'jane-street', name: 'Jane Street' },
  { id: 'de-shaw', name: 'D. E. Shaw & Co.' },
  { id: 'minimax', name: 'MiniMax' },
  { id: 'qnx', name: 'QNX' },
];

export const findSponsor = (id: string) => RESUME_SPONSORS.find((s) => s.id === id);

/** Vercel rejects request bodies over 4.5 MB, so uploads stay safely under that. */
export const MAX_RESUME_BYTES = 4 * 1024 * 1024;

/** How long a sponsor's emailed sign-in link works. */
export const LOGIN_LINK_MINUTES = 15;
/** How long a sponsor stays signed in. */
export const SPONSOR_SESSION_HOURS = 12;
/** Sign-in links one visitor can request for one address per hour. */
export const LOGIN_LINKS_PER_HOUR = 5;
/** Sign-in links one address can be sent per hour, across all visitors. */
export const LOGIN_LINKS_PER_ADDRESS = 20;

/** How long an email confirmation link works. */
export const CONFIRM_LINK_HOURS = 24;
/** Confirmation emails one student can trigger per hour. */
export const CONFIRM_EMAILS_PER_HOUR = 5;
/** Confirmation emails one address can be sent per hour, whoever asks. */
export const CONFIRM_EMAILS_PER_ADDRESS = 3;

/** Event reminders go out this many days before a sponsor's event. */
export const EVENT_REMINDER_LEAD_DAYS = 3;
/** The monthly reminder goes out on the first cron run within this many days of the 1st. */
export const MONTHLY_WINDOW_DAYS = 5;
/** Students who replaced their resume this recently skip the monthly reminder. */
export const FRESH_RESUME_DAYS = 10;

export const REMINDER_TIME_ZONE = 'America/New_York';

/** NetIDs of board members who can manage sponsor contacts and events. */
export const adminNetids = () =>
  (process.env.RESUME_BANK_ADMINS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

export const isAdminNetid = (netid: string) => adminNetids().includes(netid.toLowerCase());

export const baseUrl = () => {
  const url = process.env.BASE_URL;
  if (!url) throw new Error('Please define the BASE_URL environment variable');
  return url.replace(/\/$/, '');
};
