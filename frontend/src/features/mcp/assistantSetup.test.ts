import { describe, expect, it } from 'vitest'
import { assistants, assistantSetup } from './assistantSetup'

const endpoint = 'http://localhost:5173/mcp'
describe('assistant setup', () => {
  it.each(assistants)('provides endpoint-specific setup for $label', ({ value }) => {
    const setup = assistantSetup(value, endpoint)
    expect(setup.value).toContain(endpoint)
    expect(setup.instructions).not.toBe('')
    expect(setup.docs).toMatch(/^https:\/\//)
  })
  it('uses the native HTTP schema for Cursor and Copilot', () => {
    expect(JSON.parse(assistantSetup('cursor', endpoint).value)).toEqual({
      mcpServers: { 'body-dashboard': { url: endpoint } },
    })
    expect(JSON.parse(assistantSetup('copilot', endpoint).value)).toEqual({
      mcpServers: { 'body-dashboard': { type: 'http', url: endpoint } },
    })
  })
  it('gives Claude Desktop a stdio bridge and explains its requirements', () => {
    const setup = assistantSetup('claude-desktop', endpoint)
    expect((JSON.parse(setup.value) as { mcpServers: Record<string, unknown> }).mcpServers['body-dashboard']).toEqual({
      command: 'npx',
      args: ['-y', 'mcp-remote', endpoint, '--allow-http'],
    })
    expect(setup.instructions).toContain('Requires Node.js')
  })
  it('quotes the CLI endpoint instead of interpolating shell expressions', () => {
    expect(assistantSetup('claude-code', endpoint).value).toBe(
      `claude mcp add --transport http body-dashboard '${endpoint}'`,
    )
    expect(assistantSetup('claude-code', "http://host/'test").value).toContain("'\\''")
  })
})
