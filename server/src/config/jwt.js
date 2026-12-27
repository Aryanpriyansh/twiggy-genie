import jwt from 'jsonwebtoken'

const issuer = 'twiggy-genie'
const audience = 'twiggy-genie-api'

export function assertJwtConfigured() {
  const secret = process.env.JWT_SECRET
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must be set to a random value of at least 32 bytes in server/.env.')
  }
}

export function createAccessToken(userId) {
  assertJwtConfigured()
  return jwt.sign({}, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    subject: String(userId),
    issuer,
    audience,
    expiresIn: '7d',
  })
}

export function verifyAccessToken(token) {
  assertJwtConfigured()
  return jwt.verify(token, process.env.JWT_SECRET, {
    algorithms: ['HS256'],
    issuer,
    audience,
  })
}
