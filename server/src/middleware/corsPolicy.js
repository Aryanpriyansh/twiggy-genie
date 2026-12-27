const localHosts = new Set(['localhost', '127.0.0.1', '::1'])

export function isAllowedOrigin(origin, requestHostname = '') {
  if (!origin) return true
  const configured = new Set((process.env.CORS_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean))
  if (configured.has(origin)) return true
  if (process.env.NODE_ENV === 'production') return false

  try {
    const originUrl = new URL(origin)
    const originHost = originUrl.hostname.toLowerCase().replace(/^\[|\]$/g, '')
    const requestHost = requestHostname.toLowerCase().replace(/^\[|\]$/g, '')
    if (originHost === requestHost) return true
    return localHosts.has(originHost) && localHosts.has(requestHost)
  } catch {
    return false
  }
}
