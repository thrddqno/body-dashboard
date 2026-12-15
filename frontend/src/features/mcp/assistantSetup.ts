export const assistants = [
  { value: 'codex', label: 'Codex' },
  { value: 'claude-code', label: 'Claude Code' },
  { value: 'claude-desktop', label: 'Claude Desktop' },
  { value: 'cursor', label: 'Cursor' },
  { value: 'copilot', label: 'VS Code / GitHub Copilot' },
  { value: 'other', label: 'Other MCP client' },
] as const

export type Assistant = (typeof assistants)[number]['value']
type Setup = { label: string; value: string; instructions: string; docs: string }
const json = (value: unknown) => JSON.stringify(value, null, 2)

export function assistantSetup(assistant: Assistant, endpoint: string): Setup {
  switch (assistant) {
    case 'codex':
      return {
        label: 'Codex configuration',
        value: `[mcp_servers.body_dashboard]\nurl = ${JSON.stringify(endpoint)}`,
        instructions:
          'Merge this server entry into ~/.codex/config.toml, then reconnect Codex. Check /mcp to confirm the tools are available.',
        docs: 'https://developers.openai.com/codex/mcp/',
      }
    case 'claude-code':
      return {
        label: 'Claude Code command',
        // POSIX shell quoting keeps copied commands safe, including unusual hostnames.
        value: `claude mcp add --transport http body-dashboard '${endpoint.replaceAll("'", "'\\''")}'`,
        instructions:
          'Run this command in a terminal for your project, then open Claude Code and check /mcp. It saves a local connection for that project.',
        docs: 'https://code.claude.com/docs/en/mcp',
      }
    case 'claude-desktop':
      return {
        label: 'Claude Desktop configuration',
        value: json({
          mcpServers: {
            'body-dashboard': {
              command: 'npx',
              args: ['-y', 'mcp-remote', endpoint, '--allow-http'],
            },
          },
        }),
        instructions:
          'Requires Node.js. In Claude Desktop, open Settings → Developer → Edit Config. Merge this entry into claude_desktop_config.json and restart Claude. The first launch downloads the mcp-remote bridge through npx.',
        docs: 'https://github.com/geelen/mcp-remote',
      }
    case 'cursor':
      return {
        label: 'Cursor configuration',
        value: json({ mcpServers: { 'body-dashboard': { url: endpoint } } }),
        instructions:
          'Merge this server entry into .cursor/mcp.json in your project, or ~/.cursor/mcp.json for all projects. Enable Body Dashboard in Cursor’s MCP settings.',
        docs: 'https://cursor.com/docs/context/mcp',
      }
    case 'copilot':
      return {
        label: 'Copilot configuration',
        value: json({ mcpServers: { 'body-dashboard': { type: 'http', url: endpoint } } }),
        instructions:
          'In VS Code, open Chat: Open Customizations → MCP Servers → Add Server and choose HTTP. Use the server URL above. For a portable configuration, merge this entry into your workspace-root .mcp.json.',
        docs: 'https://code.visualstudio.com/docs/agents/reference/mcp-configuration',
      }
    case 'other':
      return {
        label: 'MCP server URL',
        value: endpoint,
        instructions:
          'Add a server named Body Dashboard, choose Streamable HTTP, and paste this URL. Reconnect your client and check that the available tools are listed.',
        docs: 'https://modelcontextprotocol.io/docs/learn/client-concepts',
      }
  }
}
