import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from './client'

function mockedResponse(status: number, body: unknown) {
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => Response.json(body, { status }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

afterEach(() => vi.unstubAllGlobals())

describe('Body Dashboard API', () => {
  it('encodes filters and forwards the AbortSignal', async () => {
    const fetch = mockedResponse(200, [])
    const controller = new AbortController()
    await api.workouts({ from: '2026-12-07', to: '2026-12-13' }, controller.signal)
    expect(fetch).toHaveBeenCalledWith(
      '/api/workouts?from=2026-12-07&to=2026-12-13',
      expect.objectContaining({ signal: controller.signal }),
    )
    await api.plan('2026-12-07', 'Upper & back', controller.signal)
    expect(fetch.mock.lastCall?.[0]).toBe('/api/training-plans/2026-12-07?workoutType=Upper+%26+back')
  })

  it('uses zero-based server pagination', async () => {
    const body = { workouts: [], page: 2, pageSize: 15, totalPages: 4, totalElements: 51 }
    const fetch = mockedResponse(200, body)
    await expect(api.workoutPage(2, 15)).resolves.toEqual(body)
    expect(fetch.mock.lastCall?.[0]).toBe('/api/workouts/page?page=2&size=15')
  })

  it('sends an empty JSON object when generating an analysis', async () => {
    const fetch = mockedResponse(200, { summary: 'Saved' })
    await api.generateAnalysis()
    const [, request] = fetch.mock.lastCall!
    expect(request?.method).toBe('POST')
    expect(request?.body).toBe('{}')
    expect(new Headers(request?.headers).get('Content-Type')).toBe('application/json')
  })

  it('treats 404 as absent only on lookups with an expected empty state', async () => {
    mockedResponse(404, {})
    await expect(api.dailyLog('2026-12-07')).resolves.toBeNull()
    await expect(api.plan('2026-12-07')).resolves.toBeNull()
    await expect(api.latestAnalysis()).resolves.toBeNull()
    await expect(api.dashboard()).rejects.toMatchObject({ status: 404 })
  })

  it('keeps validation and connection errors distinguishable', async () => {
    mockedResponse(400, {
      message: 'Request validation failed',
      fieldErrors: { weightKg: 'Weight is required', unexpected: 17 },
    })
    await expect(
      api.createMeasurement({ date: '', weightKg: 0, waistCm: null, bodyFatPercentage: null }),
    ).rejects.toMatchObject({ status: 400, fieldErrors: { weightKg: 'Weight is required' } })
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(api.dashboard()).rejects.toBeInstanceOf(ApiError)
    await expect(api.dashboard()).rejects.toMatchObject({ status: 0 })
  })

  it('preserves request cancellation', async () => {
    const controller = new AbortController()
    const aborted = new DOMException('Aborted', 'AbortError')
    controller.abort()
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(aborted))
    await expect(api.dashboard(controller.signal)).rejects.toBe(aborted)
  })
})
