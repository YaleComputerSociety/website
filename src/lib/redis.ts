import { createClient } from 'redis';

type Client = ReturnType<typeof createClient>;

// One connection per server instance, kept across hot reloads in development.
const holder = globalThis as unknown as { __ycsRedis?: Promise<Client> };

export function getRedis(): Promise<Client> {
  if (!holder.__ycsRedis) {
    const url = process.env.REDIS_URL;
    if (!url) throw new Error('Please define the REDIS_URL environment variable');
    const client = createClient({ url });
    client.on('error', (error) => console.error('Redis error:', error));
    holder.__ycsRedis = client.connect().catch((error) => {
      holder.__ycsRedis = undefined;
      throw error;
    }) as Promise<Client>;
  }
  return holder.__ycsRedis;
}
