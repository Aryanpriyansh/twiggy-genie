import mongoose from 'mongoose'
import { z } from 'zod'
import Cart from '../models/Cart.js'
import Dish from '../models/Dish.js'
import OrderConfirmation from '../models/OrderConfirmation.js'
import Restaurant from '../models/Restaurant.js'
import User from '../models/User.js'
import {
  getCartSubtotalPaise,
  getCartItemsGuardrailError,
  getDishRestriction,
  hasExceededBudget,
  getRestaurantAvailabilityError,
} from '../services/commerceGuardrails.js'

const addItemSchema = z.object({
  dishId: z.string().trim().min(1).max(64),
  quantity: z.number().int().min(1).max(99).default(1),
}).strict()

const quantitySchema = z.object({ quantity: z.number().int().min(1).max(99) }).strict()

async function findDish(identifier) {
  if (mongoose.isObjectIdOrHexString(identifier)) {
    return Dish.findOne({ $or: [{ datasetId: identifier }, { _id: identifier }] })
  }
  return Dish.findOne({ datasetId: identifier })
}

async function loadCart(userId) {
  return Cart.findOne({ user: userId })
    .select('+checkoutConfirmationId')
    .populate('restaurant')
    .populate('items.dish')
}

function serializeCart(cart) {
  const items = (cart?.items || []).map(item => ({
    dishId: item.dish.datasetId,
    name: item.dish.name,
    quantity: item.quantity,
    unitPricePaise: item.dish.pricePaise,
    lineTotalPaise: item.dish.pricePaise * item.quantity,
    dietCategory: item.dish.dietCategory,
    jainFriendly: item.dish.jainFriendly,
    allergens: item.dish.allergens,
  }))
  return {
    cartId: cart ? String(cart._id) : null,
    revision: cart?.revision || 0,
    restaurant: cart?.restaurant ? {
      id: cart.restaurant.datasetId,
      name: cart.restaurant.name,
      isOpen: cart.restaurant.isOpen,
    } : null,
    items,
    subtotalPaise: items.reduce((total, item) => total + item.lineTotalPaise, 0),
  }
}

function checkBody(schema, body, response) {
  const parsed = schema.safeParse(body)
  if (parsed.success) return parsed.data
  response.status(400).json({
    error: 'Invalid cart request.',
    details: parsed.error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })),
  })
  return null
}

async function invalidatePreviews(userId) {
  await OrderConfirmation.updateMany(
    { user: userId, usedAt: null, invalidatedAt: null },
    { $set: { invalidatedAt: new Date() } },
  )
}

async function currentUser(userId) {
  return User.findById(userId)
}

async function ensureDishAndRestaurantAllowed(dish, user) {
  if (!dish) return { error: 'Dish not found.' }
  const restriction = getDishRestriction(dish, user)
  if (restriction) return { error: restriction, status: 403 }
  const restaurant = await Restaurant.findById(dish.restaurant)
  if (!restaurant) return { error: 'The dish restaurant could not be found.', status: 404 }
  const closedError = getRestaurantAvailabilityError(restaurant)
  if (closedError) return { error: closedError, status: 409 }
  return { restaurant }
}

async function createOrChangeCart(userId, restaurantId, changeItems) {
  const user = await User.findById(userId)
  if (!user) return { conflict: 'Authenticated user no longer exists.' }
  const restaurant = await Restaurant.findById(restaurantId)
  if (!restaurant?.isOpen) return { conflict: 'This restaurant is currently closed.', status: 409 }

  let cart = await Cart.findOne({ user: userId })
    .select('+checkoutConfirmationId')
    .populate('items.dish')
  if (!cart) {
    try {
      const items = changeItems([]).map(item => ({ dish: item.dish?._id || item.dish, quantity: item.quantity }))
      cart = await Cart.create({ user: userId, restaurant: restaurantId, items, revision: 1 })
      return cart
    } catch (error) {
      if (error?.code !== 11000) throw error
      cart = await Cart.findOne({ user: userId })
        .select('+checkoutConfirmationId')
        .populate('items.dish')
    }
  }

  if (!cart) throw new Error('Cart could not be loaded after creation.')
  if (cart.checkoutConfirmationId) {
    return { conflict: 'Checkout is in progress for this cart.' }
  }
  if (cart.restaurant && String(cart.restaurant) !== String(restaurantId)) {
    return { conflict: 'A cart can contain dishes from one restaurant at a time.' }
  }

  const items = changeItems(cart.items).map(item => ({ dish: item.dish?._id || item.dish, quantity: item.quantity }))
  if (items.some(item => item.quantity > 99)) {
    return { conflict: 'A dish quantity cannot exceed 99.', status: 400 }
  }
  const dishes = await Dish.find({ _id: { $in: items.map(item => item.dish) } })
  const dishById = new Map(dishes.map(dish => [String(dish._id), dish]))
  for (const item of items) {
    const dish = dishById.get(String(item.dish))
    if (!dish) return { conflict: 'A cart dish is no longer available.' }
    if (String(dish.restaurant) !== String(restaurantId)) {
      return { conflict: 'A cart can contain dishes from one restaurant at a time.' }
    }
  }
  const guardrailError = getCartItemsGuardrailError(items.map(item => ({ dish: dishById.get(String(item.dish)), quantity: item.quantity })), user)
  if (guardrailError) return { conflict: guardrailError, status: 403 }

  const updated = await Cart.findOneAndUpdate(
    { _id: cart._id, user: userId, revision: cart.revision, checkoutConfirmationId: null },
    { $set: { items, restaurant: items.length ? restaurantId : null }, $inc: { revision: 1 } },
    { new: true, runValidators: true },
  ).select('+checkoutConfirmationId')

  return updated || { conflict: 'The cart changed in another request. Please refresh and retry.' }
}

export async function viewCart(request, response, next) {
  try {
    const cart = await loadCart(request.auth.userId)
    return response.json({ cart: serializeCart(cart) })
  } catch (error) {
    return next(error)
  }
}

export async function addCartItem(request, response, next) {
  const data = checkBody(addItemSchema, request.body, response)
  if (!data) return
  try {
    const [user, dish] = await Promise.all([currentUser(request.auth.userId), findDish(data.dishId)])
    if (!user) return response.status(401).json({ error: 'Authenticated user no longer exists.' })
    const allowed = await ensureDishAndRestaurantAllowed(dish, user)
    if (allowed.error) return response.status(allowed.status || 404).json({ error: allowed.error })

    const current = await Cart.findOne({ user: user._id }).populate('items.dish')
    const currentItems = current?.items || []
    const nextItems = currentItems.map(item => ({ dish: item.dish, quantity: item.quantity }))
    const existing = nextItems.find(item => String(item.dish._id) === String(dish._id))
    if (existing) existing.quantity += data.quantity
    else nextItems.push({ dish, quantity: data.quantity })
    if (nextItems.some(item => item.quantity > 99)) {
      return response.status(400).json({ error: 'A dish quantity cannot exceed 99.' })
    }
    const subtotalPaise = nextItems.reduce((total, item) => total + item.dish.pricePaise * item.quantity, 0)
    if (hasExceededBudget(user, subtotalPaise)) {
      return response.status(403).json({ error: 'Adding this dish would exceed the budget on the account.' })
    }

    const cart = await createOrChangeCart(user._id, allowed.restaurant._id, items => {
      const updatedItems = items.map(item => ({ dish: item.dish, quantity: item.quantity }))
      const match = updatedItems.find(item => String(item.dish) === String(dish._id))
      if (match) match.quantity += data.quantity
      else updatedItems.push({ dish: dish._id, quantity: data.quantity })
      return updatedItems
    })
    if (cart.conflict) return response.status(cart.status || 409).json({ error: cart.conflict })
    await invalidatePreviews(user._id)
    const populated = await loadCart(user._id)
    return response.status(201).json({ cart: serializeCart(populated) })
  } catch (error) {
    return next(error)
  }
}

async function modifyItem(request, response, next, mode) {
  const data = mode === 'set' ? checkBody(quantitySchema, request.body, response) : {}
  if (!data) return
  try {
    const user = await currentUser(request.auth.userId)
    if (!user) return response.status(401).json({ error: 'Authenticated user no longer exists.' })
    const dish = await findDish(request.params.dishId)
    if (!dish) return response.status(404).json({ error: 'Dish not found.' })

    const existingCart = await Cart.findOne({ user: user._id }).select('+checkoutConfirmationId')
    if (!existingCart || !existingCart.items.some(item => String(item.dish) === String(dish._id))) {
      return response.status(404).json({ error: 'Dish is not in this user cart.' })
    }
    if (existingCart.checkoutConfirmationId) return response.status(409).json({ error: 'Checkout is in progress for this cart.' })
    if (mode === 'set' && data.quantity > existingCart.items.find(item => String(item.dish) === String(dish._id)).quantity) {
      const allowed = await ensureDishAndRestaurantAllowed(dish, user)
      if (allowed.error) return response.status(allowed.status || 404).json({ error: allowed.error })
      const total = await Promise.all(existingCart.items.map(async item => {
        const currentDish = String(item.dish) === String(dish._id) ? dish : await Dish.findById(item.dish)
        if (!currentDish) throw new Error('A cart dish is no longer available.')
        const quantity = String(item.dish) === String(dish._id) ? data.quantity : item.quantity
        return currentDish.pricePaise * quantity
      }))
      if (hasExceededBudget(user, total.reduce((sum, line) => sum + line, 0))) {
        return response.status(403).json({ error: 'This change would exceed the budget on the account.' })
      }
    }

    const cart = await Cart.findOneAndUpdate(
      { _id: existingCart._id, user: user._id, revision: existingCart.revision, checkoutConfirmationId: null },
      mode === 'set'
        ? { $set: { 'items.$[line].quantity': data.quantity }, $inc: { revision: 1 } }
        : { $pull: { items: { dish: dish._id } }, $inc: { revision: 1 } },
      mode === 'set'
        ? { new: true, runValidators: true, arrayFilters: [{ 'line.dish': dish._id }] }
        : { new: true, runValidators: true },
    )
    if (!cart) return response.status(409).json({ error: 'The cart changed in another request. Please refresh and retry.' })
    if (cart.items.length === 0) {
      await Cart.updateOne({ _id: cart._id, user: user._id, revision: cart.revision }, { $set: { restaurant: null } })
    }
    await invalidatePreviews(user._id)
    return response.json({ cart: serializeCart(await loadCart(user._id)) })
  } catch (error) {
    return next(error)
  }
}

export function setCartItemQuantity(request, response, next) {
  return modifyItem(request, response, next, 'set')
}

export function removeCartItem(request, response, next) {
  return modifyItem(request, response, next, 'remove')
}

export async function clearCart(request, response, next) {
  try {
    const cart = await Cart.findOne({ user: request.auth.userId }).select('+checkoutConfirmationId')
    if (!cart) return response.json({ cart: serializeCart(null) })
    if (cart.checkoutConfirmationId) return response.status(409).json({ error: 'Checkout is in progress for this cart.' })
    const updated = await Cart.findOneAndUpdate(
      { _id: cart._id, user: request.auth.userId, revision: cart.revision, checkoutConfirmationId: null },
      { $set: { items: [], restaurant: null }, $inc: { revision: 1 } },
      { new: true, runValidators: true },
    )
    if (!updated) return response.status(409).json({ error: 'The cart changed in another request. Please refresh and retry.' })
    await invalidatePreviews(request.auth.userId)
    return response.json({ cart: serializeCart(updated) })
  } catch (error) {
    return next(error)
  }
}

export { getCartSubtotalPaise }
