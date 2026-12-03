// What the resume bank pages use to talk to the API. Runs in the browser.

import type { ResumeSponsor } from './config';
import type { ReminderReport } from './reminders';
import type { SharedStudent } from './store';
import type { AccessLogEntry, OptIns, SponsorEvent } from './types';
import type { ProfileInput } from './validate';
import type { studentView } from './views';

export type StudentView = ReturnType<typeof studentView>;

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/resume-bank${path}`, init);
  } catch {
    throw new ApiError("Couldn't reach the server. Check your connection and try again.", 0);
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      typeof body.error === 'string' ? body.error : 'Something went wrong. Try again.',
      response.status
    );
  }
  return body as T;
}

const jsonBody = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const api = {
  me: () => call<StudentView>('/me'),
  saveProfile: (profile: ProfileInput) =>
    call<StudentView & { confirmationSent: boolean }>('/me', jsonBody('PUT', profile)),
  deleteEverything: () => call<{ ok: true }>('/me', { method: 'DELETE' }),
  uploadResume: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return call<StudentView>('/resume', { method: 'POST', body: form });
  },
  setOptIn: (sponsorId: string, optedIn: boolean) =>
    call<{ optIns: OptIns }>('/opt-ins', jsonBody('PUT', { sponsorId, optedIn })),
};

export type SponsorView = { sponsor: ResumeSponsor; email: string; students: SharedStudent[] };

export const sponsorApi = {
  students: () => call<SponsorView>('/sponsor/students'),
  sendLink: (email: string) => call<{ ok: true }>('/sponsor/login', jsonBody('POST', { email })),
  verify: (token: string) => call<{ ok: true }>('/sponsor/verify', jsonBody('POST', { token })),
  signOut: () => call<{ ok: true }>('/sponsor/logout', { method: 'POST' }),
};

export type BoardSponsor = ResumeSponsor & { shared: number; contacts: string[] };
export type BoardView = {
  students: number;
  sponsors: BoardSponsor[];
  events: SponsorEvent[];
  log: AccessLogEntry[];
};

export const boardApi = {
  overview: () => call<BoardView>('/admin'),
  addContact: (sponsorId: string, email: string) =>
    call<{ contacts: string[] }>('/admin/contacts', jsonBody('POST', { sponsorId, email })),
  removeContact: (sponsorId: string, email: string) =>
    call<{ contacts: string[] }>('/admin/contacts', jsonBody('DELETE', { sponsorId, email })),
  addEvent: (event: Omit<SponsorEvent, 'id'>) =>
    call<{ events: SponsorEvent[] }>('/admin/events', jsonBody('POST', event)),
  removeEvent: (id: string) =>
    call<{ events: SponsorEvent[] }>('/admin/events', jsonBody('DELETE', { id })),
  runReminders: () => call<{ report: ReminderReport }>('/admin/reminders', { method: 'POST' }),
};

/** "184 KB" or "1.2 MB". */
export const fileSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** "Dec 2". */
export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** "Dec 2" for a calendar date written as YYYY-MM-DD, whatever the reader's time zone. */
export const shortDay = (date: string) => shortDate(`${date}T12:00:00`);

/** "Dec 3, 2:14 PM". */
export const shortDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

export const messageFrom = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Try again.';

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const COUNT_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
export const countWord = (n: number) => COUNT_WORDS[n] ?? String(n);
