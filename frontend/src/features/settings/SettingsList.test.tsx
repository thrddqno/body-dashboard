import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { SettingsList, type SettingsItem } from './SettingsList'

function show(...items: SettingsItem[]) {
  render(
    <MemoryRouter>
      <SettingsList groups={[{ title: 'Group', note: 'About these', items }]} />
    </MemoryRouter>,
  )
  return userEvent.setup()
}

it('names its group and links to screens and websites', () => {
  show(
    { kind: 'link', label: 'Sync', to: '/settings/sync' },
    { kind: 'link', label: 'Site', to: 'https://example.com' },
  )
  expect(screen.getByRole('region', { name: 'Group' })).toHaveTextContent('About these')
  expect(screen.getByRole('link', { name: 'Sync' })).toHaveAttribute('href', '/settings/sync')
  expect(screen.getByRole('link', { name: 'Site' })).toHaveAttribute('target', '_blank')
})

it('switches a setting, and not while it is disabled', async () => {
  const onChange = vi.fn()
  const user = show(
    { kind: 'toggle', label: 'Remind me', checked: true, onChange },
    { kind: 'toggle', label: 'Locked', checked: false, disabled: true, onChange },
  )
  expect(screen.getByRole('switch', { name: 'Remind me' })).toBeChecked()
  await user.click(screen.getByRole('switch', { name: 'Locked' }))
  expect(onChange).not.toHaveBeenCalled()
  await user.click(screen.getByRole('switch', { name: 'Remind me' }))
  expect(onChange).toHaveBeenCalledExactlyOnceWith(false)
})

it('picks one option in a sheet and closes it, without saving the same choice again', async () => {
  const onChange = vi.fn()
  const options = [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ]
  const user = show({ kind: 'choice', label: 'Appearance', value: 'light', options, onChange })
  await user.click(screen.getByRole('button', { name: /Appearance/ }))
  expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked()
  await user.click(screen.getByRole('radio', { name: 'Light' }))
  expect(onChange).not.toHaveBeenCalled()
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Appearance/ })).toHaveAttribute('data-state', 'closed'),
  )
  await user.click(screen.getByRole('button', { name: /Appearance/ }))
  await user.click(screen.getByRole('radio', { name: 'Dark' }))
  expect(onChange).toHaveBeenCalledExactlyOnceWith('dark')
})
