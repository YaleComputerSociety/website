// What the resume bank pages use to talk to the API. Runs in the browser.

import type { OptIns } from './types';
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

/** "184 KB" or "1.2 MB". */
export const fileSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** "Dec 2". */
export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const COUNT_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
export const countWord = (n: number) => COUNT_WORDS[n] ?? String(n);
