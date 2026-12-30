import { Activity, Moon, Sun } from 'lucide-react'
import { Tooltip } from 'radix-ui'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { isApp } from '../api/client'
import { inSection, sections } from '../app/navigation'
import { PhoneNav } from '../features/phone/PhoneNav'
import { mobileMedia, useMedia } from '../hooks/useMedia'
import { Notifications } from './Notifications'
import { QuickActions } from './QuickActions'
import { Button, Hint } from './ui'

/** In the phone app, asks to pair before showing any screen. */
const PhoneGate = isApp ? lazy(() => import('../local/Pairing').then((x) => ({ default: x.PhoneGate }))) : null
const LiveWorkoutBar = isApp ? lazy(() => import('../local/LiveWorkoutBar')) : null

type Theme = 'light' | 'dark'
export type ThemePreference = Theme | 'system'
export type ShellContext = {
  theme: Theme
  preference: ThemePreference
  setPreference: (next: ThemePreference) => void
}

function readTheme(): ThemePreference {
  const value = localStorage.getItem('body-dashboard-theme')
  return value === 'light' || value === 'dark' ? value : 'system'
}

export function AppShell() {
  const mobile = useMedia(mobileMedia)
  const [preference, setSaved] = useState(readTheme)
  const systemDark = useMedia('(prefers-color-scheme: dark)')
  const theme = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference
  const { pathname, search } = useLocation()
  const query = new URLSearchParams(search)
  // Logging a workout and sharing it use the whole phone screen.
  const logging = pathname.startsWith('/workout/') || ['done', 'camera', 'share'].some((step) => query.has(step))
  const lastPath = useRef(pathname)
  const main = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    const canvas = getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim()
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', canvas)
  }, [theme])

  useEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [pathname])

  function setPreference(next: ThemePreference) {
    if (next === 'system') localStorage.removeItem('body-dashboard-theme')
    else localStorage.setItem('body-dashboard-theme', next)
    setSaved(next)
  }

  const context: ShellContext = { theme, preference, setPreference }
  const ThemeIcon = theme === 'dark' ? Sun : Moon
  const switchLabel = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
  return (
    <Tooltip.Provider delayDuration={350}>
      <div className={`app-shell ${logging ? 'logging' : ''}`}>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <header className="shell-header">
          <Link to="/" className="brand" aria-label="Body Dashboard, Today">
            <span className="brand-mark">
              <Activity size={22} aria-hidden="true" />
            </span>
            <span className="brand-name">
              Body
              <br /> Dashboard
            </span>
          </Link>
        </header>
        <aside className="sidebar" aria-label="Workspace">
          <nav aria-label="Main navigation">
            {sections.map((section) => {
              const { to, label, icon: Icon } = section
              return (
                <Link key={to} to={to} aria-current={inSection(section, pathname) ? 'page' : undefined}>
                  <Icon size={19} aria-hidden="true" />
                  {label}
                </Link>
              )
            })}
          </nav>
          <div className="sidebar-tools">
            {!mobile && <QuickActions />}
            <Hint label={switchLabel}>
              <Button
                variant="ghost"
                className="icon-button"
                onClick={() => setPreference(theme === 'dark' ? 'light' : 'dark')}
                aria-label={switchLabel}
              >
                <ThemeIcon size={18} aria-hidden="true" />
              </Button>
            </Hint>
          </div>
        </aside>
        <main ref={main} id="main-content" className="main-content" tabIndex={-1}>
          {PhoneGate ? (
            <Suspense>
              <PhoneGate theme={theme}>
                <Outlet context={context} />
              </PhoneGate>
            </Suspense>
          ) : (
            <Outlet context={context} />
          )}
        </main>
        {LiveWorkoutBar && !logging && (
          <Suspense>
            <LiveWorkoutBar />
          </Suspense>
        )}
        {mobile && <PhoneNav />}
        <Notifications theme={theme} mobile={mobile} />
      </div>
    </Tooltip.Provider>
  )
}
