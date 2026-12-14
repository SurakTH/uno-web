import type { NextFunction, Request, Response } from 'express';
import { redis } from './redis.js';

interface RateLimitOptions {
  prefix: string;
  windowSeconds: number;
  maxRequests: number;
}

const memoryCounters = new Map<string, { count: number; expiresAt: number }>();

const LUA_RATE_LIMIT = `
local c = redis.call('INCR', KEYS[1])
if c == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('PTTL', KEYS[1])
return {c, ttl}
`;

function getClientIp(req: Request): string {
  // Relies on Express `trust proxy = 1` so nginx $remote_addr cannot be spoofed via X-Forwarded-For
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function pruneMemoryCounters(now: number): void {
  if (memoryCounters.size <= 500) return;
  for (const [k, v] of memoryCounters) {
    if (v.expiresAt <= now) {
      memoryCounters.delete(k);
    }
  }
  if (memoryCounters.size >= 10_000) {
    for (const k of memoryCounters.keys()) {
      memoryCounters.delete(k);
      if (memoryCounters.size < 9_500) break;
    }
  }
}

/**
 * Sliding-bucket API rate limiter backed by Redis with an automatic in-memory fallback.
 */
export function createRateLimiter(opts: RateLimitOptions) {
  const windowMs = opts.windowSeconds * 1000;
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const ip = getClientIp(req);
    const key = `uno:rl:${opts.prefix}:${ip}`;

    try {
      const raw = (await redis.eval(LUA_RATE_LIMIT, 1, key, String(windowMs))) as [number, number];
      const count = Number(raw?.[0] ?? 1);
      const pttlMs = Number(raw?.[1] ?? windowMs);
      if (count > opts.maxRequests) {
        const retrySec = Math.max(1, Math.ceil((pttlMs > 0 ? pttlMs : windowMs) / 1000));
        res.setHeader('Retry-After', String(retrySec));
        res.status(429).json({ error: 'RATE_LIMITED' });
        return;
      }
      next();
    } catch {
      const now = Date.now();
      pruneMemoryCounters(now);
      const entry = memoryCounters.get(key);
      if (!entry || entry.expiresAt <= now) {
        memoryCounters.set(key, { count: 1, expiresAt: now + windowMs });
        next();
        return;
      }
      entry.count += 1;
      if (entry.count > opts.maxRequests) {
        res.setHeader('Retry-After', String(Math.max(1, Math.ceil((entry.expiresAt - now) / 1000))));
        res.status(429).json({ error: 'RATE_LIMITED' });
        return;
      }
      next();
    }
  };
}
