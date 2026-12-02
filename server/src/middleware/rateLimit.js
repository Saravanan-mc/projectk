const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 10 * 60 * 1000;

export function createLoginLimiter() {
  const attempts = new Map();

  function getLockState(usernameKey) {
    const entry = attempts.get(usernameKey);
    if (!entry) return { locked: false, remainingMs: 0 };
    if (entry.lockedUntil && Date.now() < entry.lockedUntil) {
      return { locked: true, remainingMs: entry.lockedUntil - Date.now() };
    }
    if (entry.lockedUntil && Date.now() >= entry.lockedUntil) {
      attempts.delete(usernameKey);
      return { locked: false, remainingMs: 0 };
    }
    return { locked: false, remainingMs: 0 };
  }

  function recordFailure(usernameKey) {
    const now = Date.now();
    const prev = attempts.get(usernameKey) || { count: 0, lockedUntil: 0 };
    const nextCount = prev.count + 1;
    if (nextCount >= MAX_FAILED_ATTEMPTS) {
      const lockedUntil = now + LOCK_DURATION_MS;
      attempts.set(usernameKey, { count: nextCount, lockedUntil });
      return { locked: true, attemptsLeft: 0, remainingMs: LOCK_DURATION_MS };
    }
    attempts.set(usernameKey, { count: nextCount, lockedUntil: 0 });
    return {
      locked: false,
      attemptsLeft: MAX_FAILED_ATTEMPTS - nextCount,
      remainingMs: 0,
    };
  }

  function reset(usernameKey) {
    attempts.delete(usernameKey);
  }

  return { getLockState, recordFailure, reset };
}

export function createApiRateLimiter({ windowMs = 60_000, max = 300 } = {}) {
  const hits = new Map();

  return function rateLimit(req, res, next) {
    const key = req.ip || 'global';
    const now = Date.now();
    if (hits.size > 1000) {
      for (const [k, v] of hits.entries()) {
        if (now > v.resetAt) hits.delete(k);
      }
    }
    const entry = hits.get(key);
    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      return res.status(429).json({ error: 'Too many requests. Please slow down.' });
    }
    next();
  };
}
