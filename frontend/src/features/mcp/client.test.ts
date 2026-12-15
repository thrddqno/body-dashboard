import { beforeEach, expect, it, vi } from 'vitest'
import { checkMcpConnection } from './client'
import { StreamableHTTPError } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  listTools: vi.fn(),
  close: vi.fn(),
  terminateSession: vi.fn(),
}))
vi.mock('@modelcontextprotocol/sdk/client/index.js', () => ({
  Client: class {
    connect = mocks.connect
    listTools = mocks.listTools
    close = mocks.close
    getServerVersion() {
      return { name: 'body-dashboard', version: '0.0.1' }
    }
    getInstructions() {
      return 'Read-only fitness records.'
    }
  },
}))
vi.mock('@modelcontextprotocol/sdk/client/streamableHttp.js', () => ({
  StreamableHTTPError: class extends Error {
    constructor(
      public code: number,
      message: string,
    ) {
      super(message)
    }
  },
  StreamableHTTPClientTransport: class {
    sessionId = 'test-session'
    terminateSession = mocks.terminateSession
  },
}))
beforeEach(() => {
  vi.resetAllMocks()
  mocks.connect.mockResolvedValue(undefined)
  mocks.close.mockResolvedValue(undefined)
  mocks.terminateSession.mockResolvedValue(undefined)
})

it('discovers paginated tools and releases its temporary MCP session', async () => {
  mocks.listTools
    .mockResolvedValueOnce({ tools: [{ name: 'get_workouts' }], nextCursor: 'next' })
    .mockResolvedValueOnce({ tools: [{ name: 'get_training_plan' }] })
  const result = await checkMcpConnection()
  expect(result.tools.map((tool) => tool.name)).toEqual(['get_workouts', 'get_training_plan'])
  expect(mocks.listTools.mock.calls[1]![0]).toEqual({ cursor: 'next' })
  expect(mocks.terminateSession).toHaveBeenCalledOnce()
  expect(mocks.close).toHaveBeenCalledOnce()
})

it('explains an unavailable endpoint and allows a later connection check', async () => {
  mocks.connect.mockRejectedValueOnce(new StreamableHTTPError(404, 'Missing'))
  await expect(checkMcpConnection()).rejects.toThrow('Enable MCP_ENABLED')
  mocks.listTools.mockResolvedValueOnce({ tools: [] })
  await expect(checkMcpConnection()).resolves.toMatchObject({ name: 'body-dashboard', tools: [] })
  expect(mocks.close).toHaveBeenCalledTimes(2)
})

it('preserves cancellation and closes even when session deletion fails', async () => {
  const controller = new AbortController()
  controller.abort()
  const error = new Error('Cancelled')
  mocks.connect.mockRejectedValueOnce(error)
  mocks.terminateSession.mockRejectedValueOnce(new Error('DELETE unavailable'))
  await expect(checkMcpConnection(controller.signal)).rejects.toBe(error)
  expect(mocks.close).toHaveBeenCalledOnce()
})
