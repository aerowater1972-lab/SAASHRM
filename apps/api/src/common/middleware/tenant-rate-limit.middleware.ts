import { Request, Response, NextFunction } from 'express';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();
const WINDOW_MS = 60_000;
const DEFAULT_LIMIT = 100;

const EXCLUDED_PREFIXES = ['/health', '/api/docs', '/openapi.json', '/favicon.ico'];

function isExcluded(url: string): boolean {
  return EXCLUDED_PREFIXES.some((p) => url === p || url.startsWith(p));
}

/**
 * Middleware rate limit per tenant (x-tenant-id) + method + path.
 * Window 1 menit, default 100 request. Hasil disimpan in-memory;
 * untuk multi-instance produksi ganti store dengan Redis.
 */
export function tenantRateLimit(req: Request, res: Response, next: NextFunction) {
  const url = req.originalUrl || req.url || '';
  if (isExcluded(url)) return next();

  const tenantId = (req.headers['x-tenant-id'] as string) || 'anonymous';
  const key = `${tenantId}:${req.method}:${url}`;
  const limit = DEFAULT_LIMIT;
  const now = Date.now();

  let entry = store.get(key);
  if (!entry || now >= entry.resetAt) {
    entry = { count: 1, resetAt: now + WINDOW_MS };
    store.set(key, entry);
  } else {
    entry.count += 1;
  }

  res.set('X-RateLimit-Limit', limit.toString());
  res.set('X-RateLimit-Remaining', Math.max(0, limit - entry.count).toString());
  res.set('X-RateLimit-Reset', entry.resetAt.toString());

  if (entry.count > limit) {
    const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    res.set('Retry-After', retryAfter.toString());
    res.status(429).json({
      message: 'Too many requests',
      retryAfter,
      limit,
      remaining: 0,
    });
    return;
  }

  next();
}
