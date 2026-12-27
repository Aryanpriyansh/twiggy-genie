import express from 'express'
import mongoose from 'mongoose'
import authRoutes from './routes/authRoutes.js'
import evalRoutes from './routes/evalRoutes.js'
import restaurantRoutes from './routes/restaurantRoutes.js'
import cartRoutes from './routes/cartRoutes.js'
import orderRoutes from './routes/orderRoutes.js'
import genieRoutes from './routes/genieRoutes.js'
import { attachMcpRoutes } from './mcp/routes.js'
import { isAllowedOrigin } from './middleware/corsPolicy.js'

const app = express()

app.disable('x-powered-by')
app.use((request, response, next) => {
  const origin = request.get('origin')
  if (origin && isAllowedOrigin(origin, request.hostname)) {
    response.set('Access-Control-Allow-Origin', origin)
    response.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    response.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
    response.vary('Origin')
  }
  if (request.method === 'OPTIONS') return response.status(204).end()
  return next()
})
app.use(express.json({ limit: '32kb' }))

app.get('/health', (_request, response) => {
  const databaseConnected = mongoose.connection.readyState === 1
  response.status(databaseConnected ? 200 : 503).json({
    status: databaseConnected ? 'ok' : 'unavailable',
    database: databaseConnected ? 'connected' : 'disconnected',
  })
})

app.use('/api/auth', authRoutes)
app.use('/api/eval', evalRoutes)
app.use('/api/restaurants', restaurantRoutes)
app.use('/api/cart', cartRoutes)
app.use('/api/orders', orderRoutes)
app.use('/api/genie', genieRoutes)
attachMcpRoutes(app)

app.use((error, _request, response, _next) => {
  if (error?.type === 'entity.parse.failed') {
    return response.status(400).json({ error: 'Request body must be valid JSON.' })
  }
  console.error('Unhandled API error:', error)
  return response.status(500).json({ error: 'An unexpected server error occurred.' })
})

export default app
