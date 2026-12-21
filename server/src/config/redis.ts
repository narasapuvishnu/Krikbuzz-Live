import Redis from 'ioredis';
import { env } from './env';

let pubClient: Redis | null = null;
let subClient: Redis | null = null;
let cmdClient: Redis | null = null;
let redisAvailable = false;

export function isRedisEnabled(): boolean {
  return Boolean(env.REDIS_URL && env.REDIS_URL.trim().length > 0 && redisAvailable);
}

export async function initRedis(): Promise<void> {
  if (!env.REDIS_URL || env.REDIS_URL.trim().length === 0) {
    console.log('[Redis] REDIS_URL not configured; running in single-instance mode.');
    return;
  }

  try {
    const options = {
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      lazyConnect: true,
      retryStrategy: (times: number) => Math.min(times * 500, 5000),
    };

    cmdClient = new Redis(env.REDIS_URL, options);
    pubClient = new Redis(env.REDIS_URL, options);
    subClient = new Redis(env.REDIS_URL, options);

    await Promise.all([cmdClient.connect(), pubClient.connect(), subClient.connect()]);
    redisAvailable = true;
    console.log('[Redis] Connected (cmd, pub, sub)');

    for (const [name, client] of [
      ['cmd', cmdClient],
      ['pub', pubClient],
      ['sub', subClient],
    ] as const) {
      client.on('error', (err) => {
        console.warn(`[Redis:${name}] error:`, err.message);
      });
    }
  } catch (err) {
    console.warn('[Redis] Connection failed, falling back to single-instance mode:', (err as Error).message);
    redisAvailable = false;
    await closeRedis();
  }
}

export function getRedisCmd(): Redis | null {
  return redisAvailable ? cmdClient : null;
}

export function getRedisPub(): Redis | null {
  return redisAvailable ? pubClient : null;
}

export function getRedisSub(): Redis | null {
  return redisAvailable ? subClient : null;
}

export async function closeRedis(): Promise<void> {
  redisAvailable = false;
  await Promise.allSettled([
    cmdClient?.quit(),
    pubClient?.quit(),
    subClient?.quit(),
  ]);
  cmdClient = null;
  pubClient = null;
  subClient = null;
}
