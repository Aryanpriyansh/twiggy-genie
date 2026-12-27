import { Router } from 'express'
import { approveGenieOrder, streamGenieChat } from '../controllers/genieController.js'
import { authenticate } from '../middleware/authenticate.js'

const router = Router()

router.post('/chat', authenticate, streamGenieChat)
router.post('/approve', authenticate, approveGenieOrder)

export default router
