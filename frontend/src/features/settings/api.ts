import { apiRequest } from '../../api/client'

export type Provider = 'NONE' | 'CLAUDE_CODE' | 'CODEX' | 'OPENAI_COMPATIBLE'
export type ConnectorOptions = {
  provider: Provider
  claudeModel: string
  codexModel: string
  apiModel: string
  apiBaseUrl: string
  apiTimeoutSeconds: number
  cliTimeoutSeconds: number
}
export type Settings = { config: ConnectorOptions; apiKeyConfigured: boolean; source: 'saved' | 'environment' }
export type SettingsUpdate = { config: ConnectorOptions; apiKey?: string; clearApiKey: boolean }
export type ConnectionCheck = { provider: string; status: string; message: string }
export const settingsKey = ['settings', 'ai'] as const
export const connectorStatusKey = ['settings', 'ai', 'status'] as const
export const settingsApi = {
  get: (signal?: AbortSignal) => apiRequest<Settings>('/settings/ai', { signal }),
  save: (body: SettingsUpdate) => apiRequest<Settings>('/settings/ai', { method: 'PUT', body }),
  status: (signal?: AbortSignal) => apiRequest<ConnectionCheck[]>('/settings/ai/status', { signal }),
  test: (body: SettingsUpdate) => apiRequest<ConnectionCheck>('/settings/ai/test', { method: 'POST', body }),
}
export const providers: { value: Provider; label: string; description: string }[] = [
  { value: 'CODEX', label: 'Codex', description: 'Use the Codex CLI and its existing sign-in.' },
  { value: 'CLAUDE_CODE', label: 'Claude Code', description: 'Use the Claude Code CLI and its existing sign-in.' },
  {
    value: 'OPENAI_COMPATIBLE',
    label: 'API connector',
    description: 'Connect an OpenAI-compatible service using an API key.',
  },
  { value: 'NONE', label: 'Disabled', description: 'Keep tracking and analytics available without AI.' },
]
