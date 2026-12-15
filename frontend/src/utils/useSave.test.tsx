import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster } from 'sonner'
import { expect, it, vi } from 'vitest'
import { ErrorState } from '../components/shared'
import { useSave } from '../hooks/useSave'

it('retains the attempted payload and retries it only after user action', async () => {
  const user = userEvent.setup()
  const save = vi
    .fn<(value: number) => Promise<number>>()
    .mockRejectedValueOnce(new Error('Server unavailable'))
    .mockResolvedValueOnce(72)
  const committed = vi.fn()
  function Form() {
    const mutation = useSave({ save, success: 'Saved', onSaved: committed })
    return (
      <>
        <button onClick={() => mutation.submit(72)}>Save</button>
        {mutation.isError && <ErrorState error={mutation.error} retry={mutation.retry} />}
      </>
    )
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Form />
      <Toaster />
    </QueryClientProvider>,
  )
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Server unavailable')
  expect(save).toHaveBeenCalledOnce()
  const inlineRetry = screen.getByRole('alert').parentElement!.querySelector('button')!
  await user.click(inlineRetry)
  expect(await screen.findByText('Saved')).toBeVisible()
  expect(save.mock.calls).toEqual([[72], [72]])
  expect(committed).toHaveBeenCalledWith(72)
})
