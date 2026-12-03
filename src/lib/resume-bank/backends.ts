// The real services behind the resume bank: Redis for records, Vercel Blob for PDFs.
// In local development, when those aren't configured, it falls back to memory and a
// folder on disk so the portal can be tried without any accounts. Production never falls back.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { del, get, put } from '@vercel/blob';

import { getRedis } from '../redis';
import { memoryKv, type Kv } from './kv';

const isProduction = process.env.NODE_ENV === 'production';
const holder = globalThis as unknown as { __ycsResumeKv?: Kv };

function redisKv(): Kv {
  return {
    async get(key) {
      return (await getRedis()).get(key);
    },
    async set(key, value, opts) {
      const result = await (
        await getRedis()
      ).set(key, value, {
        ...(opts?.ttlSeconds ? { expiration: { type: 'EX', value: opts.ttlSeconds } } : {}),
        ...(opts?.onlyIfAbsent ? { condition: 'NX' } : {}),
      });
      return result === 'OK';
    },
    async getDel(key) {
      return (await getRedis()).getDel(key);
    },
    async del(...keys) {
      if (keys.length) await (await getRedis()).del(keys);
    },
    async incr(key, ttlSeconds) {
      const redis = await getRedis();
      const count = await redis.incr(key);
      if (count === 1) await redis.expire(key, ttlSeconds);
      return count;
    },
    async sAdd(key, member) {
      await (await getRedis()).sAdd(key, member);
    },
    async sRem(key, member) {
      await (await getRedis()).sRem(key, member);
    },
    async sMembers(key) {
      return (await getRedis()).sMembers(key);
    },
    async sIsMember(key, member) {
      return Boolean(await (await getRedis()).sIsMember(key, member));
    },
    async hSet(key, field, value) {
      await (await getRedis()).hSet(key, field, value);
    },
    async hDel(key, field) {
      await (await getRedis()).hDel(key, field);
    },
    async hGet(key, field) {
      return (await (await getRedis()).hGet(key, field)) ?? null;
    },
    async hGetAll(key) {
      return { ...(await (await getRedis()).hGetAll(key)) };
    },
    async lPushTrim(key, value, keep) {
      const redis = await getRedis();
      await redis.lPush(key, value);
      await redis.lTrim(key, 0, keep - 1);
    },
    async lRange(key, start, stop) {
      return (await getRedis()).lRange(key, start, stop);
    },
  };
}

export function getKv(): Kv {
  if (process.env.REDIS_URL) return redisKv();
  if (isProduction) throw new Error('Please define the REDIS_URL environment variable');
  if (!holder.__ycsResumeKv) {
    console.warn('[resume-bank] REDIS_URL is not set: keeping records in memory for this dev run.');
    holder.__ycsResumeKv = memoryKv();
  }
  return holder.__ycsResumeKv;
}

export interface ResumeFiles {
  /** Stores a PDF and returns the path to keep in the student's record. */
  save(netid: string, bytes: Uint8Array): Promise<string>;
  /** Opens a stored PDF, or null if it's gone. */
  open(path: string): Promise<{ stream: ReadableStream<Uint8Array>; size: number } | null>;
  remove(path: string): Promise<void>;
}

/** Private Vercel Blob store: files can only be read with the server's token. */
const blobFiles: ResumeFiles = {
  async save(netid, bytes) {
    const blob = await put(`resumes/${netid}/${randomUUID()}.pdf`, Buffer.from(bytes), {
      access: 'private',
      contentType: 'application/pdf',
      addRandomSuffix: false,
    });
    return blob.pathname;
  },
  async open(pathname) {
    // Skip the CDN cache so a replaced or deleted resume is never served stale.
    const result = await get(pathname, { access: 'private', useCache: false });
    if (!result || result.statusCode !== 200) return null;
    return { stream: result.stream, size: result.blob.size };
  },
  async remove(pathname) {
    await del(pathname);
  },
};

const DEV_DIR = path.join(process.cwd(), '.resume-bank-dev');

const diskFiles: ResumeFiles = {
  async save(netid, bytes) {
    const relative = path.join(netid, `${randomUUID()}.pdf`);
    await fs.mkdir(path.join(DEV_DIR, netid), { recursive: true });
    await fs.writeFile(path.join(DEV_DIR, relative), bytes);
    return relative;
  },
  async open(relative) {
    try {
      const bytes = await fs.readFile(path.join(DEV_DIR, relative));
      return { stream: new Blob([new Uint8Array(bytes)]).stream(), size: bytes.length };
    } catch {
      return null;
    }
  },
  async remove(relative) {
    await fs.rm(path.join(DEV_DIR, relative), { force: true });
  },
};

export function getFiles(): ResumeFiles {
  if (process.env.BLOB_READ_WRITE_TOKEN) return blobFiles;
  if (isProduction) {
    throw new Error('Please define the BLOB_READ_WRITE_TOKEN environment variable');
  }
  return diskFiles;
}
