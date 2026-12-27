import 'dotenv/config'
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import Cart from '../src/models/Cart.js'
import Dish from '../src/models/Dish.js'
import Order from '../src/models/Order.js'
import OrderConfirmation from '../src/models/OrderConfirmation.js'
import Restaurant from '../src/models/Restaurant.js'
import User from '../src/models/User.js'
import { placeOrder } from '../src/controllers/orderController.js'

function callPlaceOrder(userId, confirmationId) {
  return new Promise((resolve, reject) => {
    const response = {
      statusCode: 200,
      payload: null,
      status(code) { this.statusCode = code; return this },
      json(payload) { this.payload = payload; resolve({ statusCode: this.statusCode, payload }); return this },
    }
    Promise.resolve(placeOrder({ auth: { userId }, body: { confirmationId } }, response, reject)).catch(reject)
  })
}

test('confirmation ownership, expiry, cart revision, replay, and concurrent placement are enforced with MongoDB', async () => {
  const baseUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/twiggy_genie'
  const uri = new URL(baseUri)
  uri.pathname = `/twiggy_genie_phase3_${process.pid}_${randomUUID().replaceAll('-', '')}`
  await mongoose.connect(uri.toString(), { serverSelectionTimeoutMS: 5000 })

  try {
    await Promise.all([User.init(), Restaurant.init(), Dish.init(), Cart.init(), Order.init(), OrderConfirmation.init()])
    const restaurant = await Restaurant.create({ datasetId: `test-${randomUUID()}`, name: 'Phase 3 Test Kitchen', city: 'Bengaluru', isOpen: true })
    const dish = await Dish.create({ datasetId: `test-${randomUUID()}`, restaurant: restaurant._id, name: 'Test meal', dietCategory: 'veg', jainFriendly: true, pricePaise: 1_000 })

    async function createScenario({ ownerId, cartRevision = 1, expiresAt = new Date(Date.now() + 60_000), invalidatedAt = null } = {}) {
      const user = ownerId ? await User.findById(ownerId) : await User.create({ diet: 'veg', allergens: [], budgetPaise: 50_000 })
      const cart = await Cart.create({ user: user._id, restaurant: restaurant._id, items: [{ dish: dish._id, quantity: 1 }], revision: cartRevision })
      const confirmationId = randomBytes(32).toString('base64url')
      await OrderConfirmation.create({
        confirmationId, user: user._id, cart: cart._id, cartRevision,
        restaurant: restaurant._id, items: [{ dish: dish._id, quantity: 1, unitPricePaise: dish.pricePaise }],
        totalPaise: dish.pricePaise, expiresAt, invalidatedAt,
      })
      return { user, cart, confirmationId }
    }

    const concurrent = await createScenario()
    const results = await Promise.all([
      callPlaceOrder(concurrent.user._id, concurrent.confirmationId),
      callPlaceOrder(concurrent.user._id, concurrent.confirmationId),
    ])
    assert.deepEqual(results.map(result => result.statusCode).sort(), [201, 409])
    assert.equal(await Order.countDocuments({ user: concurrent.user._id }), 1)
    assert.equal((await Cart.findOne({ user: concurrent.user._id })).items.length, 0)
    assert.equal((await callPlaceOrder(concurrent.user._id, concurrent.confirmationId)).statusCode, 409)
    assert.equal(await Order.countDocuments({ user: concurrent.user._id }), 1)

    const foreignOwner = await User.create({ diet: 'veg', allergens: [] })
    const ownedByOther = await createScenario()
    assert.equal((await callPlaceOrder(foreignOwner._id, ownedByOther.confirmationId)).statusCode, 404)
    assert.equal(await Order.countDocuments({ user: foreignOwner._id }), 0)

    const expired = await createScenario({ expiresAt: new Date(Date.now() - 1_000) })
    assert.equal((await callPlaceOrder(expired.user._id, expired.confirmationId)).statusCode, 410)
    assert.equal(await Order.countDocuments({ user: expired.user._id }), 0)

    const stale = await createScenario()
    await Cart.updateOne({ _id: stale.cart._id }, { $inc: { revision: 1 } })
    assert.equal((await callPlaceOrder(stale.user._id, stale.confirmationId)).statusCode, 409)
    assert.equal(await Order.countDocuments({ user: stale.user._id }), 0)
  } finally {
    await mongoose.connection.dropDatabase()
    await mongoose.disconnect()
  }
})
