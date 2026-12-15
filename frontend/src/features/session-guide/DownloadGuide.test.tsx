import { vi, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DownloadGuide } from './DownloadGuide'
import type { TrainingPlan } from '../../api/contracts'
import { Toaster } from 'sonner'

const download = vi.hoisted(() => vi.fn())
vi.mock('./exportGuide', () => ({ downloadGuide: download }))
it('shows failure feedback and retries the attempted export', async () => {
  download.mockRejectedValueOnce(new Error('Failed')).mockResolvedValueOnce(undefined)
  const plan = { workoutType: 'UPPER_B', exercises: [{ name: 'Press' }] } as TrainingPlan
  render(
    <>
      <DownloadGuide plan={plan} />
      <Toaster />
    </>,
  )
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Download session guide (PDF)' }))
  expect(await screen.findByText('Could not prepare the session guide.')).toBeVisible()
  screen.getByRole('button', { name: 'Retry' }).focus()
  await user.keyboard('{Enter}')
  expect(await screen.findByText('Session guide downloaded.')).toBeVisible()
  expect(download).toHaveBeenCalledTimes(2)
})
it('hides the export for a rest day', () => {
  render(<DownloadGuide plan={{ workoutType: 'REST', exercises: [] } as unknown as TrainingPlan} />)
  expect(screen.queryByRole('button')).toBeNull()
})
