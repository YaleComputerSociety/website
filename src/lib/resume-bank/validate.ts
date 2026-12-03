// Pure checks and formatting helpers. No I/O here, so these are easy to test.

import { MAX_RESUME_BYTES } from './config';
import type { Profile } from './types';

export type ProfileInput = Pick<Profile, 'name' | 'email' | 'classYear' | 'major' | 'reminders'>;

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
export const isEmail = (email: string) => email.length <= 254 && EMAIL.test(email);

/** Removes control characters and collapses whitespace so stored text is one clean line. */
const clean = (value: unknown, max: number) =>
  typeof value === 'string'
    ? value
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
    : '';

export function validateProfile(input: unknown, thisYear: number): Result<ProfileInput> {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Missing profile.' };
  const raw = input as Record<string, unknown>;

  const name = clean(raw.name, 80);
  if (name.length < 2) return { ok: false, error: 'Enter your full name.' };

  const email = normalizeEmail(clean(raw.email, 254));
  if (!isEmail(email)) return { ok: false, error: 'Enter a valid email address.' };

  const classYear = Number(raw.classYear);
  if (!Number.isInteger(classYear) || classYear < thisYear - 1 || classYear > thisYear + 6) {
    return { ok: false, error: 'Enter your graduation year.' };
  }

  const major = clean(raw.major, 80);
  const reminders = raw.reminders !== false;

  return { ok: true, value: { name, email, classYear, major, reminders } };
}

/** A PDF starts with "%PDF-". The browser's reported type alone can't be trusted. */
export function checkResume(bytes: Uint8Array): Result<true> {
  if (bytes.length === 0) return { ok: false, error: 'That file is empty.' };
  if (bytes.length > MAX_RESUME_BYTES) {
    return { ok: false, error: 'Resumes must be 4 MB or smaller.' };
  }
  const magic = [0x25, 0x50, 0x44, 0x46, 0x2d];
  if (!magic.every((byte, i) => bytes[i] === byte)) {
    return { ok: false, error: 'Upload your resume as a PDF.' };
  }
  return { ok: true, value: true };
}

/** Keeps the student's own file name for display, without paths or odd characters. */
export function displayFilename(original: string): string {
  const base = original.split(/[\\/]/).pop() ?? '';
  const safe = base
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f"<>|:*?]/g, '')
    .trim()
    .slice(0, 120);
  if (!safe) return 'resume.pdf';
  return /\.pdf$/i.test(safe) ? safe : `${safe}.pdf`;
}

/** File name sponsors get, built from the student's name: "Okafor_Maya_Resume.pdf". */
export function sponsorFilename(name: string): string {
  const parts = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9\s'-]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'Resume.pdf';
  const last = parts[parts.length - 1];
  const first = parts.slice(0, -1).join('_');
  const stem = [last, first]
    .filter(Boolean)
    .join('_')
    .replace(/[^A-Za-z0-9_'-]/g, '');
  return `${stem || 'Student'}_Resume.pdf`;
}

/** Quotes a CSV cell, and defuses cells a spreadsheet would run as a formula. */
export function csvCell(value: string | number): string {
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export const csvRow = (cells: (string | number)[]) => cells.map(csvCell).join(',');
