import test from 'node:test'
import assert from 'node:assert/strict'
import { calculatePayableTotalPaise, getAllergenStorageAliases, getDishRestriction, getCartItemsGuardrailError, getCartSubtotalPaise, getEffectiveBudgetPaise, hasExceededBudget, normalizeAllergen, getRestaurantAvailabilityError, getConfirmationStateError, ownedByUser, restrictDietToProfile } from '../src/services/commerceGuardrails.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { buildServer } from '../src/mcp/tools.js'
import { orderTransitions } from '../src/services/orderStatusSimulator.js'
import { createAuthRateLimiter } from '../src/middleware/authRateLimit.js'
import { fallbackReply } from '../src/controllers/genieController.js'
import Order from '../src/models/Order.js'
import OrderStatusEvent from '../src/models/OrderStatusEvent.js'
import { isAllowedOrigin } from '../src/middleware/corsPolicy.js'
import { getDeliveryEstimate } from '../src/services/deliveryEta.js'

const dish = (overrides = {}) => ({
  dietCategory: 'veg', jainFriendly: true, allergens: [], pricePaise: 25000,
  ...overrides,
})

test('normalizes common allergen aliases before comparing', () => {
  assert.equal(normalizeAllergen('peanuts'), 'peanut')
  assert.match(getDishRestriction(dish({ allergens: ['peanut'] }), { diet: 'veg', allergens: ['groundnuts'] }), /declared allergen/i)
  assert.equal(normalizeAllergen('tree_nut'), normalizeAllergen('tree nuts'))
  assert.match(getDishRestriction(dish({ allergens: ['tree_nut'] }), { diet: 'veg', allergens: ['tree nuts'] }), /declared allergen/i)
  for (const [profileAlias, dishAlias, expected] of [
    ['dairy', 'milk', 'milk'], ['groundnut', 'peanuts', 'peanut'], ['wheat', 'gluten', 'gluten'],
    ['tree nuts', 'almond', 'tree_nut'], ['soya', 'soy', 'soy'], ['eggs', 'egg', 'egg'],
  ]) {
    assert.equal(normalizeAllergen(profileAlias), expected)
    assert.match(getDishRestriction(dish({ allergens: [dishAlias] }), { diet: 'veg', allergens: [profileAlias] }), /declared allergen/i)
    assert.ok(getAllergenStorageAliases([profileAlias]).includes(dishAlias))
  }
})

test('requested diets can only keep or tighten the authenticated profile', () => {
  assert.equal(restrictDietToProfile('veg', 'nonveg'), 'veg')
  assert.equal(restrictDietToProfile('veg', 'jain'), 'jain')
  assert.equal(restrictDietToProfile('jain', 'veg'), 'jain')
  assert.equal(restrictDietToProfile('eggetarian', 'nonveg'), 'eggetarian')
  assert.equal(restrictDietToProfile('nonveg', 'veg'), 'veg')
})

test('profile and requested budgets resolve to the stricter limit', () => {
  assert.equal(getEffectiveBudgetPaise(50_000, 30_000), 30_000)
  assert.equal(getEffectiveBudgetPaise(30_000, 50_000), 30_000)
  assert.equal(getEffectiveBudgetPaise(null, 30_000), 30_000)
  assert.equal(getEffectiveBudgetPaise(50_000, null), 50_000)
  assert.equal(getEffectiveBudgetPaise(null, null), null)
})

test('shared cart, preview, and placement guardrails reject unsafe or over-budget snapshots', () => {
  const user = { diet: 'veg', allergens: ['dairy'], budgetPaise: 50_000 }
  assert.match(getCartItemsGuardrailError([{ dish: dish({ allergens: ['milk'] }), quantity: 1 }], user), /allergen/i)
  assert.match(getCartItemsGuardrailError([{ dish: dish({ dietCategory: 'nonveg' }), quantity: 1 }], user), /vegetarian/i)
  assert.match(getCartItemsGuardrailError([{ dish: dish({ pricePaise: 50_001 }), quantity: 1 }], user), /budget/i)
  assert.equal(getCartItemsGuardrailError([{ dish: dish({ pricePaise: 50_000 }), quantity: 1 }], user), null)
})

test('blocks non-vegetarian dishes for vegetarian accounts', () => {
  assert.match(getDishRestriction(dish({ dietCategory: 'nonveg' }), { diet: 'veg', allergens: [] }), /vegetarian/i)
})

test('blocks egg dishes for vegetarian and non-veg dishes for eggetarian accounts', () => {
  assert.ok(getDishRestriction(dish({ dietCategory: 'eggetarian' }), { diet: 'veg', allergens: [] }))
  assert.ok(getDishRestriction(dish({ dietCategory: 'nonveg' }), { diet: 'eggetarian', allergens: [] }))
  assert.equal(getDishRestriction(dish({ dietCategory: 'eggetarian' }), { diet: 'eggetarian', allergens: [] }), null)
})

test('Jain preference requires both vegetarian and Jain-friendly labels', () => {
  const user = { diet: 'jain', allergens: [] }
  assert.ok(getDishRestriction(dish({ jainFriendly: false }), user))
  assert.ok(getDishRestriction(dish({ dietCategory: 'nonveg', jainFriendly: true }), user))
  assert.equal(getDishRestriction(dish(), user), null)
})

test('subtotal uses integer paise and budget rejects only amounts above the cap', () => {
  const total = getCartSubtotalPaise([{ dish: dish({ pricePaise: 1299 }), quantity: 2 }])
  assert.equal(total, 2598)
  assert.equal(hasExceededBudget({ budgetPaise: 2598 }, total), false)
  assert.equal(hasExceededBudget({ budgetPaise: 2597 }, total), true)
  assert.equal(hasExceededBudget({ budgetPaise: null }, total), false)
})

test('payable total includes subtotal and every applied charge', () => {
  assert.equal(calculatePayableTotalPaise(12_500, 0), 12_500)
  assert.equal(calculatePayableTotalPaise(12_500, 499), 12_999)
})

test('fallback reply returns a safe response when no tool result or error exists', () => {
  assert.match(fallbackReply([], [], null, null), /couldn’t finish that request/i)
})

test('order simulator advances every required lifecycle stage to delivered', () => {
  let status = 'placed'
  const visited = [status]
  while (orderTransitions.has(status)) {
    status = orderTransitions.get(status)[0]
    visited.push(status)
  }
  assert.deepEqual(visited, ['placed', 'accepted', 'preparing', 'out_for_delivery', 'delivered'])
  assert.equal(orderTransitions.has('confirmed'), false)
  const expected = ['placed', 'accepted', 'preparing', 'out_for_delivery', 'delivered', 'cancelled']
  assert.deepEqual(Order.schema.path('status').enumValues, expected)
  assert.deepEqual(OrderStatusEvent.schema.path('status').enumValues, expected)
})

test('closed and missing restaurants cannot accept an order', () => {
  assert.match(getRestaurantAvailabilityError({ isOpen: false }), /closed/i)
  assert.match(getRestaurantAvailabilityError(null), /closed/i)
  assert.equal(getRestaurantAvailabilityError({ isOpen: true }), null)
})

test('expired, used, and invalidated previews are rejected', () => {
  const now = new Date('2026-12-25T12:00:00Z')
  assert.match(getConfirmationStateError({ expiresAt: new Date('2026-12-25T11:59:59Z') }, now), /expired/i)
  assert.match(getConfirmationStateError({ expiresAt: new Date('2026-12-25T12:01:00Z'), usedAt: now }, now), /already been used/i)
  assert.match(getConfirmationStateError({ expiresAt: new Date('2026-12-25T12:01:00Z'), invalidatedAt: now }, now), /invalidated/i)
  assert.equal(getConfirmationStateError({ expiresAt: new Date('2026-12-25T12:01:00Z') }, now), null)
})

test('order ownership filters always scope the authenticated user', () => {
  const filter = ownedByUser('user-a', { _id: 'order-x' })
  assert.deepEqual(filter, { _id: 'order-x', user: 'user-a' })
  assert.notEqual(filter.user, 'user-b')
})

test('authentication rate limits are per IP and reset after the configured window', () => {
  let now = 10_000
  const middleware = createAuthRateLimiter({ limit: 2, windowMs: 1_000, now: () => now })
  const request = ip => ({ ip })
  const response = () => ({
    statusCode: 200,
    headers: {},
    body: null,
    set(name, value) { this.headers[name] = value; return this },
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
  })
  let nextCalls = 0
  middleware(request('192.0.2.1'), response(), () => { nextCalls += 1 })
  middleware(request('192.0.2.1'), response(), () => { nextCalls += 1 })
  const blocked = response()
  middleware(request('192.0.2.1'), blocked, () => { nextCalls += 1 })
  assert.equal(blocked.statusCode, 429)
  assert.equal(blocked.headers['Retry-After'], '1')
  assert.equal(nextCalls, 2)
  middleware(request('192.0.2.2'), response(), () => { nextCalls += 1 })
  assert.equal(nextCalls, 3)
  now += 1_000
  middleware(request('192.0.2.1'), response(), () => { nextCalls += 1 })
  assert.equal(nextCalls, 4)
})

test('production CORS uses an exact explicit allowlist', () => {
  const oldMode = process.env.NODE_ENV
  const oldOrigins = process.env.CORS_ORIGINS
  process.env.NODE_ENV = 'production'
  process.env.CORS_ORIGINS = 'https://genie.example.com, https://admin.example.com'
  try {
    assert.equal(isAllowedOrigin('https://genie.example.com', 'api.example.com'), true)
    assert.equal(isAllowedOrigin('https://genie.example.com.attacker.test', 'api.example.com'), false)
    assert.equal(isAllowedOrigin('http://localhost:5173', 'api.example.com'), false)
  } finally {
    if (oldMode == null) delete process.env.NODE_ENV
    else process.env.NODE_ENV = oldMode
    if (oldOrigins == null) delete process.env.CORS_ORIGINS
    else process.env.CORS_ORIGINS = oldOrigins
  }
})

test('ETA estimates include preparation and distance travel and identify their source', () => {
  const point = { latitude: 12.9, longitude: 77.6 }
  const addressBased = getDeliveryEstimate({ origin: point, originType: 'profile_coordinates', restaurantLocation: point, preparationTimeMinutes: 18 })
  assert.deepEqual(addressBased, {
    distanceKm: 0, preparationTimeMinutes: 18, travelTimeMinutes: 0,
    deliveryEtaMinutes: 18, etaBasis: 'profile_coordinates',
  })
  const cityEstimate = getDeliveryEstimate({
    origin: { latitude: 0, longitude: 0 }, originType: 'city_center_estimate',
    restaurantLocation: { latitude: 1, longitude: 0 }, preparationTimeMinutes: 20,
  })
  assert.equal(cityEstimate.etaBasis, 'city_center_estimate')
  assert.equal(cityEstimate.deliveryEtaMinutes, 243)
  assert.equal(getDeliveryEstimate({ origin: null, restaurantLocation: point, preparationTimeMinutes: 20 }).deliveryEtaMinutes, null)
  assert.equal(getDeliveryEstimate({ origin: point, restaurantLocation: null, preparationTimeMinutes: 20 }).travelTimeMinutes, null)
})

test('MCP exposes the required eight tools to a standard client without custom approval headers', async () => {
  const server = buildServer('507f1f77bcf86cd799439011')
  const client = new Client({ name: 'guardrail-test', version: '1.0.0' })
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  try {
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
    const { tools } = await client.listTools()
    assert.deepEqual(tools.map(item => item.name).sort(), [
      'add_to_cart', 'cancel_order', 'get_menu', 'place_order', 'preview_order',
      'search_restaurants', 'track_order', 'view_cart',
    ])
    const placeOrder = tools.find(item => item.name === 'place_order')
    assert.ok(placeOrder.inputSchema.properties.confirmation_id)
    const searchRestaurants = tools.find(item => item.name === 'search_restaurants')
    assert.equal(searchRestaurants.outputSchema.properties.restaurants.items.properties.description, undefined)
    assert.ok(tools.find(item => item.name === 'preview_order').outputSchema.properties.preview.properties.deliveryFeePaise)
    assert.ok(tools.find(item => item.name === 'place_order').outputSchema.properties.order.properties.deliveryFeePaise)
    assert.match(tools.find(item => item.name === 'cancel_order').description, /placed or accepted/i)
    assert.doesNotMatch(tools.find(item => item.name === 'cancel_order').description, /confirmed/i)
  } finally {
    await client.close()
    await server.close()
  }
})
