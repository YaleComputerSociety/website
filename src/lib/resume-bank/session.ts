// Who is making this request. Three kinds of caller exist:
//   student  the site's existing Yale CAS cookie (`token`)
//   admin    a student whose NetID is listed in RESUME_BANK_ADMINS
//   sponsor  a contact who signed in through an emailed link (`sponsor_token`)

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { getKv } from './backends';
import { SPONSOR_SESSION_HOURS, isAdminNetid } from './config';
import { sponsorForContact } from './store';
import { readSponsorToken, readStudentToken, signSponsorToken } from './tokens';
import type { SponsorSession } from './types';

export const SPONSOR_COOKIE = 'sponsor_token';

export const jwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('Please define the JWT_SECRET environment variable');
  return secret;
};

export const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export const fail = (error: string, status: number) => json({ error }, status);

/** The signed-in student's NetID, or null. */
export async function currentNetid(): Promise<string | null> {
  const token = (await cookies()).get('token')?.value;
  return token ? readStudentToken(token, jwtSecret()) : null;
}

export async function currentAdmin(): Promise<string | null> {
  const netid = await currentNetid();
  return netid && isAdminNetid(netid) ? netid : null;
}

/**
 * The signed-in sponsor contact, or null. The contact list is checked on every request,
 * so removing a contact ends their access at once.
 */
export async function currentSponsor(): Promise<SponsorSession | null> {
  const token = (await cookies()).get(SPONSOR_COOKIE)?.value;
  const session = token ? readSponsorToken(token, jwtSecret()) : null;
  if (!session) return null;
  const sponsorId = await sponsorForContact(getKv(), session.email);
  return sponsorId === session.sponsorId ? session : null;
}

export function setSponsorCookie(response: NextResponse, session: SponsorSession) {
  response.cookies.set(SPONSOR_COOKIE, signSponsorToken(session, jwtSecret()), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * SPONSOR_SESSION_HOURS,
  });
}

export function clearSponsorCookie(response: NextResponse) {
  response.cookies.set(SPONSOR_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
}

/**
 * Rejects requests that change something unless they come from this site's own pages.
 * The student cookie is SameSite=Strict already; this also covers the sponsor cookie.
 */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true; // Same-origin fetches and non-browser clients may omit it.
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

/** Headers for sending a stored PDF to a browser. */
export function pdfHeaders(filename: string, size: number, download: boolean): HeadersInit {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '');
  return {
    'Content-Type': 'application/pdf',
    'Content-Length': String(size),
    'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  };
}
