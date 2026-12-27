import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { authenticate } from '../middleware/authenticate.js'
import { isAllowedOrigin } from '../middleware/corsPolicy.js'
import { buildServer } from './tools.js'

function methodNotAllowed(_request, response) {
  return response.status(405).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: 'Method not allowed. Send MCP requests using POST.' },
    id: null,
  })
}

export function attachMcpRoutes(app) {
  app.use('/mcp', (request, response, next) => {
    if (!isAllowedOrigin(request.get('origin'), request.hostname)) {
      return response.status(403).json({ error: 'MCP origin is not allowed.' })
    }
    const origin = request.get('origin')
    if (origin) {
      response.set('Access-Control-Allow-Origin', origin)
      response.set('Access-Control-Allow-Methods', 'POST, GET, DELETE, OPTIONS')
      response.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept, MCP-Protocol-Version, MCP-Session-Id, Last-Event-ID')
      response.set('Access-Control-Expose-Headers', 'MCP-Session-Id, MCP-Protocol-Version')
      response.vary('Origin')
    }
    if (request.method === 'OPTIONS') return response.status(204).end()
    return next()
  })

  app.post('/mcp', authenticate, async (request, response) => {
    const server = buildServer(request.auth.userId)
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    })

    try {
      await server.connect(transport)
      await transport.handleRequest(request, response, request.body)
      response.on('close', () => {
        void transport.close()
        void server.close()
      })
    } catch (error) {
      console.error('MCP request failed:', error)
      if (!response.headersSent) {
        response.status(500).json({
          jsonrpc: '2.0',
          error: { code: -32603, message: 'Internal MCP server error.' },
          id: request.body?.id ?? null,
        })
      }
      await transport.close().catch(() => {})
      await server.close().catch(() => {})
    }
  })

  app.get('/mcp', authenticate, methodNotAllowed)
  app.delete('/mcp', authenticate, methodNotAllowed)
}
