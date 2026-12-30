import { useQuery } from '@tanstack/react-query'
import { Check, Copy, Plug, RefreshCw } from 'lucide-react'
import { Tabs } from 'radix-ui'
import { toast } from 'sonner'
import { Button, Badge } from '../components/ui'
import { Empty, ErrorState, Loading, PageHeader, Panel } from '../components/shared'
import { checkMcpConnection, mcpEndpoint } from '../features/mcp/client'
import { assistants, assistantSetup } from '../features/mcp/assistantSetup'
import { timestamp } from '../utils/format'

function CopyText({ label, value }: { label: string; value: string }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(`${label} copied.`)
    } catch {
      toast.error('Could not copy. Select and copy the text below.')
    }
  }
  return (
    <div className="mcp-copy-block">
      <div className="mcp-copy-label">
        <h3>{label}</h3>
        <Button
          variant="ghost"
          className="icon-button"
          aria-label={`Copy ${label.toLowerCase()}`}
          onClick={() => void copy()}
        >
          <Copy size={16} aria-hidden="true" />
        </Button>
      </div>
      <pre tabIndex={0} aria-label={label}>
        <code>{value}</code>
      </pre>
    </div>
  )
}

export function McpPage() {
  const connection = useQuery({
    queryKey: ['mcp-connection'],
    queryFn: ({ signal }) => checkMcpConnection(signal),
    staleTime: 30_000,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const endpoint = mcpEndpoint()

  return (
    <>
      <PageHeader
        back="/you"
        title="Assistants"
        description="Connect an AI assistant to read and update your training records."
        action={
          <Button variant="primary" onClick={() => void connection.refetch()} disabled={connection.isFetching}>
            <RefreshCw size={16} aria-hidden="true" />
            <span className="action-label">{connection.isFetching ? 'Checking…' : 'Check connection'}</span>
          </Button>
        }
      />
      <div className="mcp-grid">
        <div className="page-stack">
          <Panel
            title="Local server"
            action={
              <Badge tone={connection.isError ? 'amber' : connection.isSuccess ? 'success' : 'neutral'}>
                {connection.isFetching
                  ? 'Checking'
                  : connection.isError
                    ? 'Unavailable'
                    : connection.isSuccess
                      ? 'Available'
                      : 'Unchecked'}
              </Badge>
            }
          >
            {connection.isPending ? (
              <Loading compact label="Checking MCP connection" />
            ) : connection.isError ? (
              <ErrorState error={connection.error} retry={() => void connection.refetch()} />
            ) : (
              <div className="mcp-server-details">
                <p className="mcp-server-name">
                  <Plug size={19} aria-hidden="true" />
                  {connection.data.name}
                </p>
                <p className="muted small">
                  Version {connection.data.version} · Checked {timestamp(connection.data.checkedAt)}
                </p>
                <p className="mcp-readonly">
                  <Check size={16} aria-hidden="true" />
                  Read and write tools
                </p>
                <p className="muted">
                  This check confirms the server is reachable. Connect it in your AI client to start using the tools.
                </p>
              </div>
            )}
            <CopyText label="Server URL" value={endpoint} />
            <dl className="stat-rows">
              <div>
                <dt>Transport</dt>
                <dd>Streamable HTTP</dd>
              </div>
              <div>
                <dt>Access</dt>
                <dd>This computer</dd>
              </div>
            </dl>
          </Panel>
          <Panel title="Connect an assistant">
            <Tabs.Root defaultValue="codex" className="assistant-tabs">
              <div className="assistant-tabs-scroll">
                <Tabs.List aria-label="Assistant" className="assistant-tabs-list">
                  {assistants.map((assistant) => (
                    <Tabs.Trigger
                      key={assistant.value}
                      value={assistant.value}
                      className="assistant-tab"
                      aria-label={assistant.label}
                    >
                      {assistant.value === 'copilot'
                        ? 'Copilot'
                        : assistant.value === 'other'
                          ? 'Other'
                          : assistant.label}
                    </Tabs.Trigger>
                  ))}
                </Tabs.List>
              </div>
              {assistants.map((assistant) => {
                const setup = assistantSetup(assistant.value, endpoint)
                return (
                  <Tabs.Content key={assistant.value} value={assistant.value} className="assistant-tab-panel">
                    <p className="muted">{setup.instructions}</p>
                    <CopyText label={setup.label} value={setup.value} />
                    <a className="text-link small" href={setup.docs} target="_blank" rel="noreferrer">
                      Setup documentation ↗
                    </a>
                  </Tabs.Content>
                )
              })}
            </Tabs.Root>
            <p className="muted small mcp-local-note">
              Local clients on this computer can reach this address. A hosted web client needs a reachable server.
            </p>
          </Panel>
        </div>
        <Panel title="Available tools" subtitle="Discovered from the server">
          {connection.isPending ? (
            <Loading label="Loading MCP tools" />
          ) : connection.isError ? (
            <Empty message="Check the connection to discover tools." />
          ) : connection.data.tools.length ? (
            <ul className="mcp-tools">
              {connection.data.tools.map((tool) => (
                <li key={tool.name}>
                  <h3>{tool.title && tool.title !== tool.name ? tool.title : tool.name.replaceAll('_', ' ')}</h3>
                  <code className="muted small">{tool.name}</code>
                  {tool.description && <p>{tool.description}</p>}
                  <Badge tone={tool.annotations?.readOnlyHint ? 'success' : 'neutral'}>
                    {tool.annotations?.readOnlyHint ? 'Read-only' : 'Writes data'}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <Empty message="The server has no registered tools." />
          )}
        </Panel>
      </div>
    </>
  )
}
