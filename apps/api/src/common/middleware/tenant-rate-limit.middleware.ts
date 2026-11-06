import { Request, Response, NextFunction } from 'express';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

let redis: any = null;

const EXCLUDED_PREFIXES = ['/health', '/api/docs', '/openapi.json', '/favicon.ico'];
const WINDOW_MS = 60_000;
const DEFAULT_LIMIT = 100;
const store = new Map<string, RateLimitEntry>();

/**
 * Initialize Redis client for rate limiting.
 * Call this during AppModule initialization.
 */
export function initRateLimitRedis(client: any) {
  redis = client;
}

/**
 * Check if Redis is available for rate limiting.
 */
function isRedisAvailable(): boolean {
  return redis !== null && redis !== undefined;
}

/**
 * Generate rate limit key for Redis.
 */
function generateKey(tenantId: string, method: string, url: string): string {
  return `rate-limit:${tenantId}:${method}:${url}`;
}

/**
 * Helper function for isExcluded (kept for backward compatibility).
 */
function isExcluded(url: string): boolean {
  return EXCLUDED_PREFIXES.some((p) => url === p || url.startsWith(p));
}

/**
 * Middleware rate limit per tenant (x-tenant-id) + method + path.
 * Window 1 menit, default 100 request. Uses Redis for distributed rate limiting.
 * Untuk multi-instance produksi menggunakan Redis backend.
 */
export async function tenantRateLimit(req: Request, res: Response, next: NextFunction) {
  const url = req.originalUrl || req.url || '';
  if (isExcluded(url)) return next();

  const tenantId = (req.headers['x-tenant-id'] as string) || 'anonymous';
  const key = generateKey(tenantId, req.method, url);
  const limit = DEFAULT_LIMIT;
  const now = Date.now();
  const windowMs = WINDOW_MS;

  let entry: RateLimitEntry;

  if (isRedisAvailable()) {
    // Redis-backed rate limiting for multi-instance production
    const redisKey = key;
    const existing = await redis.get(redisKey);

    if (existing) {
      const parsed = JSON.parse(existing);
      if (now >= parsed.resetAt) {
        // Window expired, reset
        entry = { count: 1, resetAt: now + windowMs };
        await redis.set(redisKey, JSON.stringify(entry), { EX: windowMs / 1000 });
      } else {
        // Increment counter
        entry = { count: parsed.count + 1, resetAt: parsed.resetAt };
        await redis.set(redisKey, JSON.stringify(entry), { EX: windowMs / 1000 });
      }
    } else {
      // First request in this window
      entry = { count: 1, resetAt: now + windowMs };
      await redis.set(redisKey, JSON.stringify(entry), { EX: windowMs / 1000 });
    }
  } else {
    // Fallback to in-memory store for development
    const existingEntry = store.get(key);
    if (!existingEntry || now >= existingEntry.resetAt) {
      entry = { count: 1, resetAt: now + WINDOW_MS };
    } else {
      entry = existingEntry;
    }
    if (!entry || now >= entry.resetAt) {
      entry = { count: 1, resetAt: now + WINDOW_MS };
      store.set(key, entry);
    } else {
      entry.count += 1;
    }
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