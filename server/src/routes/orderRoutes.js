import { Router } from 'express'
import { placeOrder, viewOrderPreview } from '../controllers/orderController.js'
import { listOrders, streamOrderTracking } from '../controllers/trackingController.js'
import { authenticate } from '../middleware/authenticate.js'

const router = Router()

router.use(authenticate)
router.post('/preview', viewOrderPreview)
router.post('/', placeOrder)
router.get('/', listOrders)
router.get('/:orderId/stream', streamOrderTracking)

export default router
