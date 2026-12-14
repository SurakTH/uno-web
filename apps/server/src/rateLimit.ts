import type { NextFunction, Request, Response } from 'express';
import { redis } from './redis.js';

interface RateLimitOptions {
  prefix: string;
  windowSeconds: number;
  maxRequests: number;
}

const memoryCounters = new Map<string, { count: number; expiresAt: number }>();

function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim().length > 0) {
    return xff.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

/**
 * Sliding-bucket API rate limiter backed by Redis with an automatic in-memory fallback.
 */
export function createRateLimiter(opts: RateLimitOptions) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const ip = getClientIp(req);
    const key = `uno:rl:${opts.prefix}:${ip}`;

    try {
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, opts.windowSeconds);
      }
      if (count > opts.maxRequests) {
        const ttl = await redis.ttl(key);
        res.setHeader('Retry-After', String(Math.max(1, ttl)));
        res.status(429).json({ error: 'RATE_LIMITED' });
        return;
      }
      next();
    } catch {
      const now = Date.now();
      const entry = memoryCounters.get(key);
      if (!entry || entry.expiresAt <= now) {
        memoryCounters.set(key, { count: 1, expiresAt: now + opts.windowSeconds * 1000 });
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
