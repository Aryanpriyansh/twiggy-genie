import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import Cart from '../models/Cart.js'
import Dish from '../models/Dish.js'
import Order from '../models/Order.js'
import OrderConfirmation from '../models/OrderConfirmation.js'
import OrderStatusEvent from '../models/OrderStatusEvent.js'
import Restaurant from '../models/Restaurant.js'
import User from '../models/User.js'
import {
  calculatePayableTotalPaise,
  getCartSubtotalPaise,
  getCartItemsGuardrailError,
  getDishRestriction,
  getRestaurantAvailabilityError,
  getConfirmationStateError,
} from '../services/commerceGuardrails.js'

const placeOrderSchema = z.object({
  confirmationId: z.string().min(40).max(100),
  additionalApproval: z.boolean().default(false),
}).strict()

async function loadOwnedCart(userId) {
  return Cart.findOne({ user: userId })
    .select('+checkoutConfirmationId')
    .populate('restaurant')
    .populate('items.dish')
}

function getSnapshotError(cart, user) {
  if (!cart || !cart.items.length || !cart.restaurant) return 'The cart is empty.'
  const closedError = getRestaurantAvailabilityError(cart.restaurant)
  if (closedError) return closedError
  for (const item of cart.items) {
    if (!item.dish) return 'A dish in the cart is no longer available.'
    if (String(item.dish.restaurant) !== String(cart.restaurant._id)) {
      return 'The cart contains dishes from more than one restaurant.'
    }
  }
  return getCartItemsGuardrailError(cart.items, user)
}

function serializePreview(cart, confirmationId, expiresAt, subtotalPaise, deliveryFeePaise) {
  const totalPaise = calculatePayableTotalPaise(subtotalPaise, deliveryFeePaise)
  return {
    confirmationId,
    expiresAt,
    restaurant: {
      id: cart.restaurant.datasetId,
      name: cart.restaurant.name,
      isOpen: cart.restaurant.isOpen,
    },
    items: cart.items.map(item => ({
      dishId: item.dish.datasetId,
      name: item.dish.name,
      quantity: item.quantity,
      unitPricePaise: item.dish.pricePaise,
      lineTotalPaise: item.dish.pricePaise * item.quantity,
    })),
    subtotalPaise,
    deliveryFeePaise,
    totalPaise,
    additionalApprovalRequired: totalPaise > 200_000,
  }
}

function serializeOrder(order) {
  return {
    id: String(order._id),
    restaurantId: order.restaurant?.datasetId || String(order.restaurant),
    items: order.items,
    subtotalPaise: order.subtotalPaise,
    deliveryFeePaise: order.deliveryFeePaise,
    totalPaise: order.totalPaise,
    status: order.status,
    createdAt: order.createdAt,
  }
}

async function finalizeConsumedCart(userId, confirmationId, order) {
  await OrderConfirmation.updateOne(
    { user: userId, confirmationId, usedAt: null },
    { $set: { usedAt: order.createdAt || new Date() } },
  )
  await Cart.findOneAndUpdate(
    { user: userId, checkoutConfirmationId: confirmationId, revision: order.cartRevision },
    { $set: { items: [], restaurant: null, checkoutConfirmationId: null }, $inc: { revision: 1 } },
    { new: true },
  )
}

export async function viewOrderPreview(request, response, next) {
  try {
    const user = await User.findById(request.auth.userId)
    if (!user) return response.status(401).json({ error: 'Authenticated user no longer exists.' })
    const cart = await loadOwnedCart(user._id)
    if (cart?.checkoutConfirmationId) return response.status(409).json({ error: 'Checkout is already in progress.' })
    const error = getSnapshotError(cart, user)
    if (error) return response.status(409).json({ error })

    const subtotalPaise = getCartSubtotalPaise(cart.items)
    const deliveryFeePaise = 0
    const totalPaise = calculatePayableTotalPaise(subtotalPaise, deliveryFeePaise)
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000)
    const confirmationId = randomBytes(32).toString('base64url')
    await OrderConfirmation.updateMany(
      { user: user._id, usedAt: null, invalidatedAt: null },
      { $set: { invalidatedAt: new Date() } },
    )
    await OrderConfirmation.create({
      confirmationId,
      user: user._id,
      cart: cart._id,
      cartRevision: cart.revision,
      restaurant: cart.restaurant._id,
      items: cart.items.map(item => ({
        dish: item.dish._id,
        quantity: item.quantity,
        unitPricePaise: item.dish.pricePaise,
      })),
      totalPaise,
      expiresAt,
    })

    return response.status(201).json({ preview: serializePreview(cart, confirmationId, expiresAt, subtotalPaise, deliveryFeePaise) })
  } catch (error) {
    return next(error)
  }
}

async function replayExistingOrder(userId, confirmationId, response) {
  const existingOrder = await Order.findOne({ user: userId, confirmationId })
    .populate('restaurant')
  if (!existingOrder) return null
  await finalizeConsumedCart(userId, confirmationId, existingOrder)
  response.status(409).json({
    error: 'This confirmation has already been used.',
    order: serializeOrder(existingOrder),
  })
  return existingOrder
}

export async function placeOrder(request, response, next) {
  const parsed = placeOrderSchema.safeParse(request.body)
  if (!parsed.success) {
    return response.status(400).json({
      error: 'Invalid order confirmation.',
      details: parsed.error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })),
    })
  }

  const { confirmationId, additionalApproval } = parsed.data
  const userId = request.auth.userId

  try {
    if (await replayExistingOrder(userId, confirmationId, response)) return

    const confirmation = await OrderConfirmation.findOne({ user: userId, confirmationId })
      .select('+confirmationId')
    const confirmationError = getConfirmationStateError(confirmation)
    if (confirmationError) {
      const status = !confirmation ? 404 : confirmation.expiresAt <= new Date() ? 410 : 409
      return response.status(status).json({ error: confirmationError })
    }
    if (confirmation.totalPaise > 200_000 && !additionalApproval) {
      return response.status(403).json({ error: 'Additional approval is required for an order above ₹2,000.' })
    }

    let cart = await loadOwnedCart(userId)
    if (!cart || String(cart._id) !== String(confirmation.cart) || cart.revision !== confirmation.cartRevision) {
      return response.status(409).json({ error: 'The cart changed after preview. Preview the order again.' })
    }
    if (cart.checkoutConfirmationId) {
      return response.status(409).json({ error: 'Checkout is already in progress.' })
    }

    const user = await User.findById(userId)
    if (!user) return response.status(401).json({ error: 'Authenticated user no longer exists.' })
    const error = getSnapshotError(cart, user)
    if (error) return response.status(409).json({ error })
    const currentTotal = getCartSubtotalPaise(cart.items)
    const sameSnapshot = currentTotal === confirmation.totalPaise
      && cart.items.length === confirmation.items.length
      && confirmation.items.every(snapshot => cart.items.some(item =>
        String(item.dish._id) === String(snapshot.dish)
        && item.quantity === snapshot.quantity
        && item.dish.pricePaise === snapshot.unitPricePaise))
    if (!sameSnapshot) return response.status(409).json({ error: 'Menu prices or cart items changed. Preview the order again.' })

    const lockedCart = await Cart.findOneAndUpdate(
      {
        _id: cart._id,
        user: userId,
        revision: confirmation.cartRevision,
        checkoutConfirmationId: null,
      },
      { $set: { checkoutConfirmationId: confirmationId } },
      { new: true },
    )
    if (!lockedCart) return response.status(409).json({ error: 'The cart changed while placing the order. Preview again.' })

    try {
      cart = await loadOwnedCart(userId)
      const finalError = getSnapshotError(cart, user)
      const finalTotal = cart ? getCartSubtotalPaise(cart.items) : -1
      if (finalError || finalTotal !== confirmation.totalPaise) {
        await Cart.updateOne({ _id: lockedCart._id, checkoutConfirmationId: confirmationId }, { $set: { checkoutConfirmationId: null } })
        return response.status(409).json({ error: finalError || 'The menu changed. Preview the order again.' })
      }

      const [restaurant, ...dishes] = await Promise.all([
        Restaurant.findById(confirmation.restaurant),
        ...confirmation.items.map(item => Dish.findById(item.dish)),
      ])
      if (getRestaurantAvailabilityError(restaurant)) {
        await Cart.updateOne({ _id: lockedCart._id, checkoutConfirmationId: confirmationId }, { $set: { checkoutConfirmationId: null } })
        return response.status(409).json({ error: 'This restaurant is currently closed.' })
      }
      if (dishes.some(dish => !dish)) {
        await Cart.updateOne({ _id: lockedCart._id, checkoutConfirmationId: confirmationId }, { $set: { checkoutConfirmationId: null } })
        return response.status(409).json({ error: 'A dish in the preview is no longer available.' })
      }
      for (const dish of dishes) {
        const restriction = getDishRestriction(dish, user)
        if (restriction) {
          await Cart.updateOne({ _id: lockedCart._id, checkoutConfirmationId: confirmationId }, { $set: { checkoutConfirmationId: null } })
          return response.status(403).json({ error: restriction })
        }
      }

      const subtotalPaise = finalTotal
      const deliveryFeePaise = 0
      const order = await Order.create({
        confirmationId,
        cart: cart._id,
        cartRevision: confirmation.cartRevision,
        user: userId,
        restaurant: restaurant._id,
        items: confirmation.items.map(snapshot => {
          const dish = dishes.find(item => String(item._id) === String(snapshot.dish))
          return {
            dish: dish._id,
            dishName: dish.name,
            quantity: snapshot.quantity,
            unitPricePaise: snapshot.unitPricePaise,
          }
        }),
        subtotalPaise,
        deliveryFeePaise,
        totalPaise: calculatePayableTotalPaise(subtotalPaise, deliveryFeePaise),
        status: 'placed',
      })
      await finalizeConsumedCart(userId, confirmationId, order)
      try {
        await OrderStatusEvent.create({
          order: order._id,
          user: userId,
          status: 'placed',
          message: 'Order placed.',
        })
      } catch (eventError) {
        console.error('Could not record the initial order status event:', eventError)
      }
      return response.status(201).json({ order: serializeOrder(order) })
    } catch (error) {
      await Cart.updateOne({ _id: lockedCart._id, checkoutConfirmationId: confirmationId }, { $set: { checkoutConfirmationId: null } })
      if (error?.code === 11000) {
        const existing = await Order.findOne({ user: userId, confirmationId }).populate('restaurant')
        if (existing) {
          await finalizeConsumedCart(userId, confirmationId, existing)
          return response.status(409).json({ error: 'This confirmation has already been used.', order: serializeOrder(existing) })
        }
        return response.status(409).json({ error: 'This cart revision already has an order.' })
      }
      return next(error)
    }
  } catch (error) {
    return next(error)
  }
}
