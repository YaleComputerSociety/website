// Signed tokens and sign-in link secrets. Pure functions: the secret is passed in.

import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';

import { CONFIRM_LINK_HOURS, SPONSOR_SESSION_HOURS } from './config';
import type { SponsorSession } from './types';

/**
 * Each kind of token carries its own `kind`, so a sponsor session can never pass for a
 * student's NetID cookie (which has no `kind`) or for an unsubscribe link.
 */
type SponsorClaims = SponsorSession & { kind: 'sponsor' };
type UnsubscribeClaims = { netid: string; kind: 'unsubscribe' };

const verify = (token: string, secret: string): Record<string, unknown> | null => {
  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
    return typeof decoded === 'object' && decoded !== null
      ? (decoded as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

/** The site's existing Yale sign-in cookie: `{ netid }` and nothing marking another kind. */
export function readStudentToken(token: string, secret: string): string | null {
  const claims = verify(token, secret);
  if (!claims || 'kind' in claims) return null;
  return typeof claims.netid === 'string' && /^[a-z0-9]{2,12}$/i.test(claims.netid)
    ? claims.netid.toLowerCase()
    : null;
}

export function signSponsorToken(session: SponsorSession, secret: string): string {
  const claims: SponsorClaims = { ...session, kind: 'sponsor' };
  return jwt.sign(claims, secret, { algorithm: 'HS256', expiresIn: `${SPONSOR_SESSION_HOURS}h` });
}

export function readSponsorToken(token: string, secret: string): SponsorSession | null {
  const claims = verify(token, secret);
  if (!claims || claims.kind !== 'sponsor') return null;
  if (typeof claims.sponsorId !== 'string' || typeof claims.email !== 'string') return null;
  return { sponsorId: claims.sponsorId, email: claims.email };
}

/** Unsubscribe links don't expire, because an old reminder email must still work. */
export function signUnsubscribeToken(netid: string, secret: string): string {
  const claims: UnsubscribeClaims = { netid, kind: 'unsubscribe' };
  return jwt.sign(claims, secret, { algorithm: 'HS256' });
}

export function readUnsubscribeToken(token: string, secret: string): string | null {
  const claims = verify(token, secret);
  if (!claims || claims.kind !== 'unsubscribe') return null;
  return typeof claims.netid === 'string' ? claims.netid : null;
}

/** The link that proves a student can read the address on their profile. */
export function signEmailToken(netid: string, email: string, secret: string): string {
  return jwt.sign({ netid, email, kind: 'confirm-email' }, secret, {
    algorithm: 'HS256',
    expiresIn: `${CONFIRM_LINK_HOURS}h`,
  });
}

export function readEmailToken(
  token: string,
  secret: string
): { netid: string; email: string } | null {
  const claims = verify(token, secret);
  if (!claims || claims.kind !== 'confirm-email') return null;
  if (typeof claims.netid !== 'string' || typeof claims.email !== 'string') return null;
  return { netid: claims.netid, email: claims.email };
}

/** The secret half of a sponsor sign-in link. Only its hash is stored. */
export const newLoginToken = () => randomBytes(32).toString('base64url');
export const hashLoginToken = (token: string) => createHash('sha256').update(token).digest('hex');
