export function createAuthRateLimiter({ limit, windowMs, now = Date.now, message = 'Too many authentication attempts. Please try again later.' }) {
  if (!Number.isInteger(limit) || limit < 1) throw new TypeError('Rate limit must be a positive integer.')
  if (!Number.isFinite(windowMs) || windowMs < 1) throw new TypeError('Rate-limit window must be positive.')

  const attemptsByIp = new Map()
  return function authRateLimiter(request, response, next) {
    const currentTime = now()
    const key = request.ip || request.socket?.remoteAddress || 'unknown'
    let record = attemptsByIp.get(key)
    if (!record || currentTime >= record.resetAt) {
      record = { attempts: 0, resetAt: currentTime + windowMs }
      attemptsByIp.set(key, record)
    }

    if (record.attempts >= limit) {
      const retryAfterSeconds = Math.max(1, Math.ceil((record.resetAt - currentTime) / 1000))
      response.set('Retry-After', String(retryAfterSeconds))
      return response.status(429).json({ error: message })
    }

    record.attempts += 1
    if (attemptsByIp.size > 10_000) {
      for (const [ip, entry] of attemptsByIp) {
        if (currentTime >= entry.resetAt) attemptsByIp.delete(ip)
      }
    }
    return next()
  }
}
