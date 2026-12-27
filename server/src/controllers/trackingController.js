import mongoose from 'mongoose'
import Order from '../models/Order.js'
import OrderStatusEvent from '../models/OrderStatusEvent.js'

export async function listOrders(request, response, next) {
  try {
    const orders = await Order.find({ user: request.auth.userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('restaurant', 'datasetId name')
      .lean()
    return response.json({ orders: orders.map(order => ({
      id: String(order._id),
      restaurantId: order.restaurant?.datasetId || String(order.restaurant),
      restaurantName: order.restaurant?.name || 'Twiggy restaurant',
      items: order.items.map(item => ({
        name: item.dishName,
        quantity: item.quantity,
        unitPricePaise: item.unitPricePaise,
      })),
      totalPaise: order.totalPaise,
      status: order.status,
      createdAt: order.createdAt,
    })) })
  } catch (error) {
    return next(error)
  }
}

export async function streamOrderTracking(request, response) {
  const { orderId } = request.params
  const userId = request.auth.userId
  if (!mongoose.isObjectIdOrHexString(orderId)) return response.status(400).json({ error: 'Order id is invalid.' })
  const order = await Order.findOne({ _id: orderId, user: userId }).lean()
  if (!order) return response.status(404).json({ error: 'Order not found for this user.' })
  response.status(200).set({ 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' }).flushHeaders()
  let sentCount = 0
  let closed = false
  let busy = false
  const write = (event, data) => response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  response.on('close', () => { closed = true; clearInterval(timer) })
  const poll = async () => {
    if (closed || busy) return
    busy = true
    try {
      const current = await Order.findOne({ _id: orderId, user: userId }).select('status updatedAt').lean()
      if (!current) { write('error', { error: 'Order no longer exists.' }); response.end(); return }
      const events = await OrderStatusEvent.find({ order: orderId, user: userId }).sort({ createdAt: 1 }).lean()
      const fresh = events.slice(sentCount)
      for (const event of fresh) {
        write('status', { status: event.status, message: event.message || null, createdAt: event.createdAt })
      }
      sentCount = events.length
      if (!events.length) write('status', { status: current.status, createdAt: current.updatedAt })
      if (['delivered', 'cancelled'].includes(current.status)) {
        write('done', { status: current.status })
        response.end()
      }
    } catch (error) {
      console.error('Order tracking stream failed:', error)
      if (!closed) { write('error', { error: 'Order tracking is temporarily unavailable.' }); response.end() }
    } finally { busy = false }
  }
  const timer = setInterval(() => { void poll() }, 3000)
  await poll()
}
