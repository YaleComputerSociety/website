// The handful of Redis commands the resume bank uses, behind an interface so the
// logic can be tested against memory and run locally without a Redis server.

export interface Kv {
  get(key: string): Promise<string | null>;
  set(
    key: string,
    value: string,
    opts?: { ttlSeconds?: number; onlyIfAbsent?: boolean }
  ): Promise<boolean>;
  /** Reads a key and deletes it in one step. */
  getDel(key: string): Promise<string | null>;
  del(...keys: string[]): Promise<void>;
  /** Adds one and returns the new count. Sets the expiry only when the key is new. */
  incr(key: string, ttlSeconds: number): Promise<number>;

  sAdd(key: string, member: string): Promise<void>;
  sRem(key: string, member: string): Promise<void>;
  sMembers(key: string): Promise<string[]>;
  sIsMember(key: string, member: string): Promise<boolean>;

  hSet(key: string, field: string, value: string): Promise<void>;
  hDel(key: string, field: string): Promise<void>;
  hGet(key: string, field: string): Promise<string | null>;
  hGetAll(key: string): Promise<Record<string, string>>;

  /** Pushes to the front of a list and keeps only the newest `keep` entries. */
  lPushTrim(key: string, value: string, keep: number): Promise<void>;
  lRange(key: string, start: number, stop: number): Promise<string[]>;
}

type Entry = { value: unknown; expiresAt?: number };

/** In-memory Kv for tests and for local development without REDIS_URL. */
export function memoryKv(now: () => number = Date.now): Kv {
  const data = new Map<string, Entry>();

  const read = <T>(key: string): T | undefined => {
    const entry = data.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt !== undefined && entry.expiresAt <= now()) {
      data.delete(key);
      return undefined;
    }
    return entry.value as T;
  };
  const set = (key: string) => {
    let s = read<Set<string>>(key);
    if (!s) data.set(key, { value: (s = new Set<string>()) });
    return s;
  };
  const hash = (key: string) => {
    let h = read<Map<string, string>>(key);
    if (!h) data.set(key, { value: (h = new Map<string, string>()) });
    return h;
  };

  return {
    async get(key) {
      return read<string>(key) ?? null;
    },
    async set(key, value, opts) {
      if (opts?.onlyIfAbsent && read(key) !== undefined) return false;
      data.set(key, {
        value,
        expiresAt: opts?.ttlSeconds ? now() + opts.ttlSeconds * 1000 : undefined,
      });
      return true;
    },
    async getDel(key) {
      const value = read<string>(key) ?? null;
      data.delete(key);
      return value;
    },
    async del(...keys) {
      keys.forEach((k) => data.delete(k));
    },
    async incr(key, ttlSeconds) {
      const current = read<string>(key);
      const next = Number(current ?? 0) + 1;
      const expiresAt =
        current === undefined ? now() + ttlSeconds * 1000 : data.get(key)?.expiresAt;
      data.set(key, { value: String(next), expiresAt });
      return next;
    },
    async sAdd(key, member) {
      set(key).add(member);
    },
    async sRem(key, member) {
      read<Set<string>>(key)?.delete(member);
    },
    async sMembers(key) {
      return Array.from(read<Set<string>>(key) ?? []);
    },
    async sIsMember(key, member) {
      return read<Set<string>>(key)?.has(member) ?? false;
    },
    async hSet(key, field, value) {
      hash(key).set(field, value);
    },
    async hDel(key, field) {
      read<Map<string, string>>(key)?.delete(field);
    },
    async hGet(key, field) {
      return read<Map<string, string>>(key)?.get(field) ?? null;
    },
    async hGetAll(key) {
      return Object.fromEntries(Array.from(read<Map<string, string>>(key) ?? []));
    },
    async lPushTrim(key, value, keep) {
      const list = read<string[]>(key) ?? [];
      list.unshift(value);
      data.set(key, { value: list.slice(0, keep) });
    },
    async lRange(key, start, stop) {
      const list = read<string[]>(key) ?? [];
      return list.slice(start, stop < 0 ? undefined : stop + 1);
    },
  };
}
