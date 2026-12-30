import { Dumbbell } from 'lucide-react'
import { NavLink, Outlet, useLocation, useOutletContext } from 'react-router-dom'
import { youPages } from '../app/navigation'
import type { ShellContext } from '../components/AppShell'
import { PageHeader } from '../components/shared'
import { Choices } from '../components/ui'
import { SettingsList, type SettingsGroup, type SettingsItem } from '../features/settings/SettingsList'
import { mobileMedia, useMedia } from '../hooks/useMedia'

const themes = [
  { value: 'system', label: 'Same as device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const

const credit: SettingsItem = {
  kind: 'link',
  to: 'https://repdb.co',
  label: 'Exercise data by RepDB',
  detail: 'repdb.co',
  icon: Dumbbell,
}

/** Wider screens keep the categories beside the open one. */
export function YouLayout() {
  const context = useOutletContext<ShellContext>()
  const mobile = useMedia(mobileMedia)
  const { pathname } = useLocation()
  if (mobile || /^\/you\/?$/.test(pathname)) return <Outlet context={context} />
  return (
    <div className="you-layout">
      <nav aria-label="You">
        {youPages.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to}>
            <Icon size={18} aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div>
        <Outlet context={context} />
      </div>
    </div>
  )
}

/** The index. The app adds what only a phone knows in local/PhoneYou.tsx. */
export function YouIndex({
  attention,
  status = {},
  note,
  about = [],
}: {
  attention?: SettingsGroup
  /** Replaces a category's detail or adds a value, by address. */
  status?: Record<string, { detail?: string; value?: string } | undefined>
  note?: string
  about?: SettingsItem[]
}) {
  const pages: SettingsGroup = {
    items: youPages.map((page) => ({ kind: 'link', ...page, ...status[page.to] })),
    note,
  }
  return (
    <>
      <PageHeader title="You" />
      <div className="you-index">
        <SettingsList
          groups={[...(attention ? [attention] : []), pages, { title: 'About', items: [...about, credit] }]}
        />
      </div>
    </>
  )
}

export const YouPage = () => <YouIndex />

export function AppearancePage() {
  const { preference, setPreference } = useOutletContext<ShellContext>()
  return (
    <>
      <PageHeader back="/you" title="Appearance" description="Kept on this device." />
      <Choices label="Appearance" value={preference} options={themes} onChange={(value) => setPreference(value!)} />
    </>
  )
}

export function HealthPage() {
  return (
    <>
      <PageHeader back="/you" title="Sleep and steps" />
      <p>Connect Mi Fitness in the phone app, under You, Sleep and steps. The readings then show here too.</p>
    </>
  )
}

export function DataPage() {
  return (
    <>
      <PageHeader back="/you" title="Data and sync" />
      <p>
        Your records are kept on this PC. The phone app has its own copy and syncs it over your home Wi-Fi. Workout
        photos stay on the phone.
      </p>
    </>
  )
}
