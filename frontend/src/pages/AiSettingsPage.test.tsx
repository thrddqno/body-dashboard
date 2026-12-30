import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import type { Settings } from '../api/contracts'
import { settingsApi } from '../api/settings'
import { AiSettingsPage } from './AiSettingsPage'

vi.mock('../api/settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/settings')>()),
  settingsApi: { get: vi.fn(), save: vi.fn(), status: vi.fn(), test: vi.fn() },
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }))
const initial: Settings = {
  config: {
    provider: 'NONE',
    claudeModel: '',
    codexModel: '',
    apiModel: 'test-model',
    apiBaseUrl: 'https://example.com/v1',
    apiTimeoutSeconds: 30,
    cliTimeoutSeconds: 180,
  },
  apiKeyConfigured: true,
  source: 'saved',
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(settingsApi.get).mockResolvedValue(structuredClone(initial))
  vi.mocked(settingsApi.status).mockResolvedValue([
    { provider: 'CODEX', status: 'READY', message: 'Installed and signed in.' },
    { provider: 'CLAUDE_CODE', status: 'SIGN_IN_REQUIRED', message: 'Sign in through the CLI.' },
  ])
})
function setup() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}
    >
      <RouterProvider router={createMemoryRouter([{ path: '/', element: <AiSettingsPage /> }])} />
    </QueryClientProvider>,
  )
}

it('shows saved state without starting a paid test or generation', async () => {
  setup()
  expect(await screen.findByRole('radio', { name: /Disabled/ })).toBeChecked()
  expect(screen.getByRole('button', { name: 'Save settings' })).toBeDisabled()
  expect(settingsApi.test).not.toHaveBeenCalled()
})

it('tests an unsaved connector and only saves on explicit submit', async () => {
  vi.mocked(settingsApi.test).mockResolvedValue({
    provider: 'CODEX',
    status: 'READY',
    message: 'Connected without fitness records.',
  })
  vi.mocked(settingsApi.save).mockImplementation(async (update) => ({ ...initial, config: update.config }))
  setup()
  fireEvent.click(await screen.findByRole('radio', { name: /Codex/ }))
  fireEvent.change(screen.getByLabelText('Model override'), { target: { value: 'my-model' } })
  fireEvent.click(screen.getByRole('button', { name: 'Test connection' }))
  expect(await screen.findByText('Connected without fitness records.')).toBeVisible()
  expect(settingsApi.test).toHaveBeenCalledWith(
    expect.objectContaining({ config: { ...initial.config, provider: 'CODEX', codexModel: 'my-model' } }),
    expect.anything(),
  )
  expect(settingsApi.save).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))
  await waitFor(() => expect(settingsApi.save).toHaveBeenCalledTimes(1))
})

it('shows sign-in instructions for signed-out Claude without claiming it is connected', async () => {
  setup()
  fireEvent.click(await screen.findByRole('radio', { name: /Claude Code/ }))
  expect(await screen.findByText('Sign-in required')).toBeVisible()
  expect(screen.getByText('claude auth login')).toBeVisible()
})

it('retains unsaved fields after a failed save and does not retry automatically', async () => {
  vi.mocked(settingsApi.save).mockRejectedValue(new Error('Could not save settings.'))
  setup()
  fireEvent.click(await screen.findByRole('radio', { name: /API connector/ }))
  fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'new-secret' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not save settings.')
  expect(screen.getByLabelText('API key')).toHaveValue('new-secret')
  expect(settingsApi.save).toHaveBeenCalledTimes(1)
})

it('supports explicit key removal while disabled and clears replacement input after save', async () => {
  vi.mocked(settingsApi.save).mockImplementation(async (update) => ({
    config: update.config,
    apiKeyConfigured: false,
    source: 'saved',
  }))
  setup()
  fireEvent.click(await screen.findByLabelText('Remove saved API key'))
  fireEvent.click(screen.getByRole('button', { name: 'Save settings' }))
  await waitFor(() =>
    expect(settingsApi.save).toHaveBeenCalledWith(expect.objectContaining({ clearApiKey: true }), expect.anything()),
  )
  await waitFor(() => expect(screen.queryByLabelText('Remove saved API key')).not.toBeInTheDocument())
})
