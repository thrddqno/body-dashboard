import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport, StreamableHTTPError } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import type { Tool } from '@modelcontextprotocol/sdk/types.js'

export interface McpConnection {
  name: string
  version: string
  instructions: string | undefined
  tools: Tool[]
  checkedAt: string
}

export const mcpEndpoint = () => new URL('/mcp', window.location.origin).href

export async function checkMcpConnection(signal?: AbortSignal): Promise<McpConnection> {
  const client = new Client({ name: 'body-dashboard-connection-check', version: '1.0.0' })
  const transport = new StreamableHTTPClientTransport(new URL(mcpEndpoint()))
  try {
    await client.connect(transport, { signal, timeout: 8_000 })
    const tools: Tool[] = []
    let cursor: string | undefined
    do {
      const result = await client.listTools({ cursor }, { signal, timeout: 8_000 })
      tools.push(...result.tools)
      cursor = result.nextCursor
    } while (cursor)
    const server = client.getServerVersion()
    return {
      name: server?.name ?? 'Body Dashboard',
      version: server?.version ?? 'Unknown',
      instructions: client.getInstructions(),
      tools,
      checkedAt: new Date().toISOString(),
    }
  } catch (error) {
    if (signal?.aborted) throw error
    if (error instanceof StreamableHTTPError && error.code === 404) {
      throw new Error('MCP is unavailable. Enable MCP_ENABLED on the backend, then check again.', { cause: error })
    }
    throw new Error(
      'Could not connect to the local MCP server. Check that the backend is running and MCP is enabled.',
      { cause: error },
    )
  } finally {
    // Session deletion is optional in MCP. Closing still releases the local stream
    // when a server rejects DELETE or the connection never initialized.
    if (transport.sessionId) await transport.terminateSession().catch(() => undefined)
    await client.close().catch(() => undefined)
  }
}
