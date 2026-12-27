import { Router } from 'express'
import {
  addCartItem,
  clearCart,
  removeCartItem,
  setCartItemQuantity,
  viewCart,
} from '../controllers/cartController.js'
import { authenticate } from '../middleware/authenticate.js'

const router = Router()

router.use(authenticate)
router.get('/', viewCart)
router.post('/items', addCartItem)
router.patch('/items/:dishId', setCartItemQuantity)
router.delete('/items/:dishId', removeCartItem)
router.delete('/', clearCart)

export default router
