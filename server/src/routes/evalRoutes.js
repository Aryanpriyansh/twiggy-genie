import { Router } from 'express'
import { createEvaluationToken } from '../controllers/authController.js'

const router = Router()

router.post('/token', createEvaluationToken)

export default router
