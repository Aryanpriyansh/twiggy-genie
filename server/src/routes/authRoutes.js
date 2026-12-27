import { Router } from 'express'
import { getCurrentUser, login, register, updateCurrentUser } from '../controllers/authController.js'
import { authenticate } from '../middleware/authenticate.js'
import { createAuthRateLimiter } from '../middleware/authRateLimit.js'

const router = Router()
const limitLogin = createAuthRateLimiter({ limit: 10, windowMs: 15 * 60 * 1000 })
const limitRegistration = createAuthRateLimiter({ limit: 5, windowMs: 60 * 60 * 1000 })

router.post('/register', limitRegistration, register)
router.post('/login', limitLogin, login)
router.get('/me', authenticate, getCurrentUser)
router.patch('/me', authenticate, updateCurrentUser)

export default router
