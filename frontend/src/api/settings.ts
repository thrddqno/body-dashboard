import { apiRequest } from './client'
import type { ConnectionCheck, Settings, SettingsUpdate } from './contracts'
import { queryKeys } from './queries'
export const settingsKey = queryKeys.settings
export const connectorStatusKey = queryKeys.connectorStatus
export const settingsApi = {
  get: (signal?: AbortSignal) => apiRequest<Settings>('/settings/ai', { signal }),
  save: (body: SettingsUpdate) => apiRequest<Settings>('/settings/ai', { method: 'PUT', body }),
  status: (signal?: AbortSignal) => apiRequest<ConnectionCheck[]>('/settings/ai/status', { signal }),
  test: (body: SettingsUpdate) => apiRequest<ConnectionCheck>('/settings/ai/test', { method: 'POST', body }),
}
