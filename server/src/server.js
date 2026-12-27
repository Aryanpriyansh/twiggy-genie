import 'dotenv/config'
import app from './app.js'
import { connectDatabase, disconnectDatabase } from './config/database.js'
import { assertJwtConfigured } from './config/jwt.js'
import { startOrderStatusSimulator } from './services/orderStatusSimulator.js'

const port = Number(process.env.PORT || 3001)

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.')
}

assertJwtConfigured()
await connectDatabase()
const server = app.listen(port, '0.0.0.0', () => {
  console.log(`Twiggy Genie API listening on port ${port}`)
})
const stopOrderSimulator = startOrderStatusSimulator()

let isShuttingDown = false
async function shutdown(signal) {
  if (isShuttingDown) return
  isShuttingDown = true
  stopOrderSimulator()
  console.log(`${signal} received; shutting down.`)
  server.close(async error => {
    try {
      await disconnectDatabase()
    } finally {
      process.exit(error ? 1 : 0)
    }
  })
}

process.once('SIGINT', () => shutdown('SIGINT'))
process.once('SIGTERM', () => shutdown('SIGTERM'))
