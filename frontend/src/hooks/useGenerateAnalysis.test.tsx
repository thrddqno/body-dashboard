import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { Toaster, toast } from 'sonner'
import { afterEach, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import type { Analysis } from '../api/contracts'
import { makeQueryClient, queries } from '../api/queries'
import { AnalysisPage } from '../pages/AnalysisPage'

afterEach(() => {
  toast.dismiss()
  vi.restoreAllMocks()
})

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

const saved: Analysis = {
  generatedAt: '2026-12-13T06:00:00Z',
  summary: 'Keep logging your training.',
  knownFacts: [],
  dataGaps: [],
  freshness: { previousWeek: false, updatedSinceGenerated: false },
  interpretation: [],
  strengths: [],
  concerns: [],
  recommendations: [],
}

function setup() {
  const cache = makeQueryClient()
  cache.setQueryDefaults(queries.analysis().queryKey, { staleTime: Infinity })
  cache.setQueryData(queries.analysis().queryKey, null)
  render(
    <QueryClientProvider client={cache}>
      <MemoryRouter initialEntries={['/progress/analysis']}>
        <nav>
          <Link to="/progress/analysis">Analysis</Link>
          <Link to="/elsewhere">Elsewhere</Link>
        </nav>
        <Routes>
          <Route path="/progress/analysis" element={<AnalysisPage />} />
          <Route path="/elsewhere" element={<p>Another page</p>} />
        </Routes>
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { cache, user: userEvent.setup() }
}

it('keeps progress across navigation, prevents duplicate requests, and shows the saved result', async () => {
  const request = deferred<Analysis>()
  const generate = vi.spyOn(api, 'generateAnalysis').mockReturnValue(request.promise)
  const { user, cache } = setup()

  await user.dblClick(screen.getByRole('button', { name: 'Generate weekly analysis' }))
  expect(await screen.findByText('Generating weekly analysis…')).toBeVisible()
  await user.click(screen.getByRole('link', { name: 'Elsewhere' }))
  expect(screen.getByText('Another page')).toBeVisible()
  expect(screen.getByText('Generating weekly analysis…')).toBeVisible()
  await user.click(screen.getByRole('link', { name: 'Analysis' }))
  expect(screen.getByRole('button', { name: 'Generating…' })).toBeDisabled()
  expect(generate).toHaveBeenCalledOnce()
  await user.click(screen.getByRole('link', { name: 'Elsewhere' }))

  await act(async () => request.resolve(saved))
  expect(await screen.findByText('Weekly analysis saved.')).toBeVisible()
  expect(screen.queryByText('Generating weekly analysis…')).not.toBeInTheDocument()
  expect(cache.getQueryData(queries.analysis().queryKey)).toEqual(saved)
  await user.click(screen.getByRole('link', { name: 'Analysis' }))
  expect(await screen.findByText(saved.summary)).toBeVisible()
  expect(screen.getByRole('button', { name: 'Generate weekly analysis' })).toBeEnabled()
})

it('reports failure after navigation and retries only on request from the notification', async () => {
  const request = deferred<Analysis>()
  const generate = vi.spyOn(api, 'generateAnalysis').mockReturnValueOnce(request.promise).mockResolvedValueOnce(saved)
  const { user, cache } = setup()

  await user.click(screen.getByRole('button', { name: 'Generate weekly analysis' }))
  await user.click(screen.getByRole('link', { name: 'Elsewhere' }))
  await act(async () => request.reject(new Error('The server could not complete the request.')))
  expect(await screen.findByText('Could not generate weekly analysis.')).toBeVisible()
  expect(generate).toHaveBeenCalledOnce()
  expect(cache.getQueryData(queries.analysis().queryKey)).toBeNull()

  screen.getByRole('button', { name: 'Retry' }).focus()
  await user.keyboard('{Enter}')
  await waitFor(() => expect(generate).toHaveBeenCalledTimes(2))
  expect(await screen.findByText('Weekly analysis saved.')).toBeVisible()
  expect(cache.getQueryData(queries.analysis().queryKey)).toEqual(saved)
})
