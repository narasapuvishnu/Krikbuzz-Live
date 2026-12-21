import rateLimit from 'express-rate-limit';
import { getRedisCmd } from '../config/redis';

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts, please try again later.' },
});

const inMemoryChatTimestamps = new Map<string, number[]>();

/**
 * Enforces a maximum of 5 chat messages per user within any rolling 10-second window.
 * Uses Redis sorted sets when available, falling back to in-memory sliding window.
 */
export async function checkChatRateLimit(userId: string): Promise<{ allowed: boolean; retryAfterMs?: number }> {
  const now = Date.now();
  const windowMs = 10_000;
  const maxMessages = 5;
  const redis = getRedisCmd();

  if (redis) {
    try {
      const key = `ratelimit:chat:${userId}`;
      const minScore = now - windowMs;
      const member = `${now}-${Math.random().toString(36).slice(2, 8)}`;

      const pipeline = redis.pipeline();
      pipeline.zremrangebyscore(key, 0, minScore);
      pipeline.zcard(key);
      const results = await pipeline.exec();
      const count = (results?.[1]?.[1] as number) ?? 0;

      if (count >= maxMessages) {
        return { allowed: false, retryAfterMs: windowMs };
      }

      await redis.zadd(key, now, member);
      await redis.pexpire(key, windowMs);
      return { allowed: true };
    } catch {
      // Fall back to in-memory if Redis fails
    }
  }

  const timestamps = (inMemoryChatTimestamps.get(userId) ?? []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxMessages) {
    const oldest = timestamps[0];
    inMemoryChatTimestamps.set(userId, timestamps);
    return { allowed: false, retryAfterMs: Math.max(1000, windowMs - (now - oldest)) };
  }
  timestamps.push(now);
  inMemoryChatTimestamps.set(userId, timestamps);
  return { allowed: true };
}
