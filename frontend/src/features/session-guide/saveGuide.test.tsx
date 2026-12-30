import { vi, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { saveGuide } from './saveGuide'
import type { TrainingPlan } from '../../api/contracts'
import { Toaster } from 'sonner'

const download = vi.hoisted(() => vi.fn())
vi.mock('./exportGuide', () => ({ downloadGuide: download }))
it('shows failure feedback and retries the attempted export', async () => {
  download.mockRejectedValueOnce(new Error('Failed')).mockResolvedValueOnce(undefined)
  render(<Toaster />)
  void saveGuide({ workoutType: 'UPPER_B', exercises: [{ name: 'Press' }] } as TrainingPlan)
  expect(await screen.findByText('Could not prepare the workout guide.')).toBeVisible()
  screen.getByRole('button', { name: 'Retry' }).focus()
  await userEvent.setup().keyboard('{Enter}')
  expect(await screen.findByText('Workout guide downloaded.')).toBeVisible()
  expect(download).toHaveBeenCalledTimes(2)
})
