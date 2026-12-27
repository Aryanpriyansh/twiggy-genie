import Order from '../models/Order.js'
import OrderStatusEvent from '../models/OrderStatusEvent.js'

export const orderTransitions = new Map([
  ['placed', ['accepted', 'Restaurant accepted your order.']],
  ['accepted', ['preparing', 'The kitchen is preparing your order.']],
  ['preparing', ['out_for_delivery', 'Your order is on the way.']],
  ['out_for_delivery', ['delivered', 'Your order has been delivered.']],
])

export async function advanceOrders() {
  const active = await Order.find({ status: { $in: [...orderTransitions.keys()] } }).select('_id user status').limit(100).lean()
  let advanced = 0
  for (const order of active) {
    const [nextStatus, message] = orderTransitions.get(order.status)
    const changed = await Order.findOneAndUpdate(
      { _id: order._id, user: order.user, status: order.status },
      { $set: { status: nextStatus } },
      { new: true },
    )
    if (!changed) continue
    await OrderStatusEvent.create({ order: order._id, user: order.user, status: nextStatus, message })
    advanced += 1
  }
  return advanced
}

export function startOrderStatusSimulator(intervalMs = 15_000) {
  const timer = setInterval(() => {
    void advanceOrders().catch(error => console.error('Order simulator tick failed:', error))
  }, intervalMs)
  timer.unref()
  return () => clearInterval(timer)
}
