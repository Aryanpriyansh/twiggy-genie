import { Router } from 'express'
import {
  getRestaurant,
  getRestaurantAvailability,
  getRestaurantMenu,
  searchRestaurants,
} from '../controllers/restaurantController.js'

const router = Router()

router.get('/', searchRestaurants)
router.get('/:restaurantId/menu', getRestaurantMenu)
router.get('/:restaurantId/availability', getRestaurantAvailability)
router.get('/:restaurantId', getRestaurant)

export default router
