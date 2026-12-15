import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { Empty, ErrorState, Loading, NotFound, Status } from './shared'
import { Field, Input } from './ui'

it('associates visible form labels and errors with their inputs', () => {
  render(
    <Field label="Sleep (hours)" error="Enter up to 24 hours.">
      {(props) => <Input {...props} />}
    </Field>,
  )
  const input = screen.getByRole('textbox', { name: 'Sleep (hours)' })
  expect(input).toBeInvalid()
  expect(input).toHaveAccessibleDescription('Enter up to 24 hours.')
})

it('announces load failures and exposes a keyboard-operable retry', async () => {
  const retry = vi.fn()
  const user = userEvent.setup()
  const { rerender } = render(<Loading label="Loading sessions" />)
  expect(screen.getByRole('status')).toHaveTextContent('Loading sessions')
  rerender(<ErrorState error={new Error('Could not load sessions.')} retry={retry} />)
  expect(screen.getByRole('alert')).toHaveTextContent('Could not load sessions.')
  await user.tab()
  expect(screen.getByRole('button', { name: 'Retry' })).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(retry).toHaveBeenCalledOnce()
})

it('renders text statuses, an empty action and a standard 404 route', () => {
  render(
    <MemoryRouter>
      <Status status="MISSED" />
      <Empty message="No records yet." action={<button>Log it</button>} />
      <NotFound />
    </MemoryRouter>,
  )
  expect(screen.getByText('Missed')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Log it' })).toBeVisible()
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Page not found')
  expect(screen.getByRole('link', { name: 'Back to Today' })).toHaveAttribute('href', '/')
})
