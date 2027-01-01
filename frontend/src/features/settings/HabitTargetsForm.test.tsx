import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { api } from '../../api/client'
import { HabitTargetsForm } from './HabitTargetsForm'

it('shows what applies, needs both times of a day, and saves one full set from its start date', async () => {
  const send = vi.spyOn(api, 'saveHabitTargets').mockResolvedValue({ startsOn: '2026-01-07', sleep: {}, dailySteps: 1 })
  const close = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <HabitTargetsForm
        targets={[{ startsOn: '2026-01-01', sleep: {}, dailySteps: 8000 }]}
        today="2026-01-07"
        close={close}
      />
    </QueryClientProvider>,
  )
  const user = userEvent.setup()
  expect(screen.getByLabelText('Daily steps')).toHaveValue('8000')
  await user.type(screen.getByLabelText('Monday bedtime'), '23:00')
  await user.click(screen.getByRole('button', { name: 'Save targets' }))
  expect(await screen.findByText('Enter both times, or leave both empty.')).toBeVisible()
  expect(send).not.toHaveBeenCalled()
  await user.type(screen.getByLabelText('Monday wake time'), '06:30')
  await user.click(screen.getByRole('button', { name: 'Use Monday’s times every day' }))
  await user.clear(screen.getByLabelText('Sunday bedtime'))
  await user.clear(screen.getByLabelText('Sunday wake time'))
  await user.click(screen.getByRole('button', { name: 'Save targets' }))
  await waitFor(() => expect(close).toHaveBeenCalled())
  const [startsOn, body] = send.mock.calls[0]!
  expect(startsOn).toBe('2026-01-07')
  expect(body.dailySteps).toBe(8000)
  expect(Object.keys(body.sleep)).toHaveLength(6)
  expect(body.sleep.SATURDAY).toEqual({ bedtime: '23:00', wakeTime: '06:30' })
})
