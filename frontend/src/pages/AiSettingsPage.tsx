import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FlaskConical, KeyRound, RefreshCw, Save, Terminal, Unplug } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { ApiError } from '../api/client'
import type { ConnectorOptions, Settings, SettingsUpdate } from '../api/contracts'
import { connectorStatusKey, settingsApi, settingsKey } from '../api/settings'
import { ErrorState, Loading, PageHeader, Panel } from '../components/shared'
import { Badge, Button, Field, Input } from '../components/ui'
import { useUnsavedChanges } from '../hooks/useUnsavedChanges'
import { providers } from '../features/settings/providers'

export function AiSettingsPage() {
  const settings = useQuery({
    queryKey: settingsKey,
    queryFn: ({ signal }) => settingsApi.get(signal),
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  })
  return (
    <>
      <PageHeader back="/you" title="AI" description="Writes the weekly analysis." />
      {settings.isPending ? (
        <Loading label="Loading AI settings" />
      ) : settings.isError ? (
        <ErrorState error={settings.error} retry={() => void settings.refetch()} />
      ) : (
        <ConnectorForm initial={settings.data} />
      )}
    </>
  )
}

function ConnectorForm({ initial }: { initial: Settings }) {
  const cache = useQueryClient()
  const [config, setConfig] = useState(initial.config)
  const [apiKey, setApiKey] = useState('')
  const [clearApiKey, setClearApiKey] = useState(false)
  const [saved, setSaved] = useState(initial)
  const [testedDraft, setTestedDraft] = useState<string | null>(null)
  const statuses = useQuery({
    queryKey: connectorStatusKey,
    queryFn: ({ signal }) => settingsApi.status(signal),
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const payload: SettingsUpdate = { config, ...(apiKey ? { apiKey } : {}), clearApiKey }
  const dirty = JSON.stringify(config) !== JSON.stringify(saved.config) || Boolean(apiKey) || clearApiKey
  const unsaved = useUnsavedChanges(dirty, 'Your changes to the AI settings will be lost.')
  const save = useMutation({
    mutationFn: settingsApi.save,
    retry: false,
    onSuccess: (result) => {
      setSaved(result)
      setApiKey('')
      setClearApiKey(false)
      setTestedDraft(null)
      cache.setQueryData(settingsKey, result)
      toast.success('AI settings saved. The next analysis will use this connector.')
    },
  })
  const test = useMutation({ mutationFn: settingsApi.test, retry: false })
  const pending = save.isPending || test.isPending
  const check = statuses.data?.find((item) => item.provider === config.provider)
  const fieldErrors = save.error instanceof ApiError ? save.error.fieldErrors : {}
  const testMatchesDraft = testedDraft === JSON.stringify(payload)
  const active = providers.find((provider) => provider.value === saved.config.provider)?.label
  const isCli = config.provider === 'CODEX' || config.provider === 'CLAUDE_CODE'

  function change<K extends keyof ConnectorOptions>(key: K, value: ConnectorOptions[K]) {
    setConfig((current) => ({ ...current, [key]: value }))
  }

  return (
    <div className="settings-ai-layout">
      <form
        className="page-stack"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate(payload)
        }}
      >
        <Panel
          title="AI connector"
          subtitle="Used when you generate analysis"
          action={<Badge tone="accent">Active: {active}</Badge>}
        >
          <fieldset className="connector-options" disabled={pending}>
            <legend className="sr-only">Choose an AI connector</legend>
            {providers.map((provider) => (
              <label
                key={provider.value}
                className={`connector-option ${config.provider === provider.value ? 'is-selected' : ''}`}
              >
                <input
                  type="radio"
                  name="provider"
                  value={provider.value}
                  checked={config.provider === provider.value}
                  onChange={() => change('provider', provider.value)}
                />
                <span>
                  <strong>{provider.label}</strong>
                  <span className="muted small">{provider.description}</span>
                </span>
              </label>
            ))}
          </fieldset>
        </Panel>

        {isCli && (
          <Panel
            className="connection-panel"
            subtitle="Use your existing CLI account for AI analysis."
            title={`${config.provider === 'CODEX' ? 'Codex' : 'Claude Code'} connection`}
            action={
              <Badge tone={check?.status === 'READY' ? 'success' : 'amber'}>
                {statuses.isFetching
                  ? 'Checking'
                  : check?.status === 'READY'
                    ? 'Signed in'
                    : check?.status === 'SIGN_IN_REQUIRED'
                      ? 'Sign-in required'
                      : 'Unavailable'}
              </Badge>
            }
          >
            <div className="connection-status">
              <span className="connection-icon">
                <Terminal size={22} aria-hidden="true" />
              </span>
              <div>
                <h3>Account access</h3>
                {statuses.isError ? (
                  <ErrorState error={statuses.error} retry={() => void statuses.refetch()} />
                ) : (
                  <p className="muted">{check?.message ?? 'Checking installation and sign-in…'}</p>
                )}
              </div>
              <Button onClick={() => void statuses.refetch()} disabled={statuses.isFetching || pending}>
                <RefreshCw size={15} aria-hidden="true" />
                Check sign-in
              </Button>
            </div>
            <div className="connection-section">
              <h3>Terminal sign-in</h3>
              <p className="muted small">Run this on the backend computer to connect or switch accounts.</p>
              <pre className="settings-command">
                <Terminal size={16} aria-hidden="true" />
                <code>{config.provider === 'CODEX' ? 'codex login' : 'claude auth login'}</code>
              </pre>
            </div>
            <div className="connection-section">
              <h3>Generation preferences</h3>
              <p className="muted small">Fine-tune the model and how long analysis can run.</p>
              <div className="settings-fields">
                <Field label="Model override" hint="Leave blank to use the CLI default.">
                  {(props) => (
                    <Input
                      {...props}
                      maxLength={150}
                      value={config.provider === 'CODEX' ? config.codexModel : config.claudeModel}
                      disabled={pending}
                      onChange={(event) =>
                        change(config.provider === 'CODEX' ? 'codexModel' : 'claudeModel', event.target.value)
                      }
                    />
                  )}
                </Field>
                <Field label="Timeout (seconds)" hint="30–300 seconds.">
                  {(props) => (
                    <Input
                      {...props}
                      type="number"
                      min={30}
                      max={300}
                      required
                      value={config.cliTimeoutSeconds || ''}
                      disabled={pending}
                      onChange={(event) => change('cliTimeoutSeconds', Number(event.target.value))}
                    />
                  )}
                </Field>
              </div>
            </div>
          </Panel>
        )}

        {config.provider === 'OPENAI_COMPATIBLE' && (
          <Panel
            className="connection-panel"
            title="API connection"
            subtitle="Use a service that supports OpenAI chat completions"
          >
            <div className="connection-status">
              <span className="connection-icon">
                <KeyRound size={22} aria-hidden="true" />
              </span>
              <div>
                <h3>Provider credentials</h3>
                <p className="muted small">
                  Connect your endpoint and model. Your API key is stored privately on the backend.
                </p>
              </div>
            </div>
            <div className="connection-section">
              <div className="settings-fields">
                <Field
                  label="Base URL"
                  error={fieldErrors['config.apiBaseUrl']}
                  hint="HTTPS endpoint, usually ending in /v1."
                >
                  {(props) => (
                    <Input
                      {...props}
                      type="url"
                      required
                      maxLength={2048}
                      value={config.apiBaseUrl}
                      disabled={pending}
                      onChange={(event) => change('apiBaseUrl', event.target.value)}
                    />
                  )}
                </Field>
                <Field label="Model" error={fieldErrors['config.apiModel']}>
                  {(props) => (
                    <Input
                      {...props}
                      required
                      maxLength={150}
                      value={config.apiModel}
                      disabled={pending}
                      onChange={(event) => change('apiModel', event.target.value)}
                    />
                  )}
                </Field>
                <Field
                  label="API key"
                  hint={
                    clearApiKey
                      ? 'The saved key will be removed when you save.'
                      : saved.apiKeyConfigured
                        ? 'A key is configured. Leave blank to keep it.'
                        : 'Stored privately on the backend computer.'
                  }
                >
                  {(props) => (
                    <Input
                      {...props}
                      type="password"
                      autoComplete="new-password"
                      maxLength={4096}
                      value={apiKey}
                      disabled={pending}
                      onChange={(event) => {
                        setApiKey(event.target.value)
                        setClearApiKey(false)
                      }}
                    />
                  )}
                </Field>
                <Field label="Timeout (seconds)" hint="1–300 seconds.">
                  {(props) => (
                    <Input
                      {...props}
                      type="number"
                      min={1}
                      max={300}
                      required
                      value={config.apiTimeoutSeconds || ''}
                      disabled={pending}
                      onChange={(event) => change('apiTimeoutSeconds', Number(event.target.value))}
                    />
                  )}
                </Field>
              </div>
            </div>
            {saved.apiKeyConfigured && (
              <label className="settings-clear-key">
                <input
                  type="checkbox"
                  checked={clearApiKey}
                  disabled={pending}
                  onChange={(event) => {
                    setClearApiKey(event.target.checked)
                    setApiKey('')
                  }}
                />
                Remove saved API key
              </label>
            )}
            {clearApiKey && (
              <p className="muted small">Select Disabled or a CLI connector before saving without an API key.</p>
            )}
          </Panel>
        )}

        {config.provider === 'NONE' && (
          <Panel
            className="connection-panel"
            title="AI is disabled"
            subtitle="Tracking and analytics are always available."
          >
            <div className="connection-status">
              <span className="connection-icon">
                <Unplug size={22} aria-hidden="true" />
              </span>
              <div>
                <h3>Continue without AI</h3>
                <p className="muted">
                  Your records and calculated analytics remain available. Select a connector whenever you want AI
                  analysis.
                </p>
              </div>
            </div>
            {saved.apiKeyConfigured && (
              <label className="settings-clear-key">
                <input
                  type="checkbox"
                  checked={clearApiKey}
                  disabled={pending}
                  onChange={(event) => setClearApiKey(event.target.checked)}
                />
                Remove saved API key
              </label>
            )}
          </Panel>
        )}
        <div className="settings-actions">
          <Button variant="primary" type="submit" disabled={pending || !dirty}>
            <Save size={16} aria-hidden="true" />
            {save.isPending ? 'Saving…' : 'Save settings'}
          </Button>
          <Button
            disabled={pending || config.provider === 'NONE'}
            onClick={() => {
              setTestedDraft(JSON.stringify(payload))
              test.mutate(payload)
            }}
          >
            <FlaskConical size={16} aria-hidden="true" />
            {test.isPending ? 'Testing…' : 'Test connection'}
          </Button>
          <span className="muted small">{dirty ? 'Unsaved changes' : 'Settings saved'}</span>
        </div>
        {save.isError && (
          <p className="field-error" role="alert">
            {save.error.message} Your changes are still here. Update the fields or save again.
          </p>
        )}
        {test.isError && testMatchesDraft && (
          <p className="field-error" role="alert">
            {test.error.message}
          </p>
        )}
        {test.data && testMatchesDraft && (
          <div role="status" className="settings-test-result">
            <Badge tone={test.data.status === 'READY' ? 'success' : 'amber'}>
              {test.data.status === 'READY' ? 'Connected' : 'Needs attention'}
            </Badge>
            <p>{test.data.message}</p>
          </div>
        )}
      </form>
      <aside className="page-stack">
        {unsaved.question}
        <Panel title="How it works">
          <p className="muted">
            The backend calculates your fitness statistics. Your chosen connector receives that snapshot and writes
            coaching observations.
          </p>
          <p className="muted">
            Analysis runs only when requested. Changing a connector keeps your saved records and previous analysis.
          </p>
        </Panel>
        <Panel title="Connection tests">
          <p className="muted">
            Testing uses the fields shown here, including unsaved changes. It sends a small synthetic prompt, uses your
            provider allowance, and does not save analysis.
          </p>
          <p className="muted">
            Claude and Codex use the sign-in on the backend computer. API keys are never returned by the server.
          </p>
        </Panel>
      </aside>
    </div>
  )
}
