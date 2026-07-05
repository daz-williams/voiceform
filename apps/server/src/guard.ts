import type { NextFunction, Request, Response } from 'express';

/**
 * Dependency-free sliding-window rate limiter for the public endpoints.
 * Per-IP, in-memory — enough to blunt abuse on a single-node install.
 */
export function rateLimit(opts: { windowMs: number; max: number; scope: string }) {
  const hits = new Map<string, number[]>();

  // Don't let the map grow unbounded.
  setInterval(() => {
    const cutoff = Date.now() - opts.windowMs;
    for (const [key, times] of hits) {
      const alive = times.filter((t) => t > cutoff);
      if (alive.length) hits.set(key, alive);
      else hits.delete(key);
    }
  }, opts.windowMs).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip || 'unknown';
    const key = `${opts.scope}:${ip}`;
    const now = Date.now();
    const times = (hits.get(key) ?? []).filter((t) => t > now - opts.windowMs);
    if (times.length >= opts.max) {
      res.setHeader('Retry-After', Math.ceil(opts.windowMs / 1000));
      return res.status(429).json({ error: 'Too many requests — slow down a little.' });
    }
    times.push(now);
    hits.set(key, times);
    next();
  };
}
