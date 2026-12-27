import { verifyAccessToken } from '../config/jwt.js'

export function authenticate(request, response, next) {
  const authorization = request.get('authorization') || ''
  const match = /^Bearer\s+([^\s]+)$/i.exec(authorization)
  if (!match) {
    return response.status(401).json({ error: 'A bearer token is required.' })
  }

  try {
    const claims = verifyAccessToken(match[1])
    request.auth = { userId: claims.sub }
    return next()
  } catch {
    return response.status(401).json({ error: 'The bearer token is invalid or expired.' })
  }
}
