import { ChevronRight, ClipboardList, Moon, Ruler, Settings, Sparkles, Sun } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { Link, Navigate, useOutletContext } from 'react-router-dom'
import { isApp } from '../api/client'
import type { ShellContext } from '../components/AppShell'
import { mobileMedia, useMedia } from '../hooks/useMedia'

const SyncStatus = isApp ? lazy(() => import('../local/PhoneSettings').then((x) => ({ default: x.SyncStatus }))) : null

const links = [
  { to: '/daily-log', label: 'Daily log', detail: 'Any day', icon: ClipboardList },
  { to: '/measurements', label: 'Measurements', detail: 'Weight, waist and body fat', icon: Ruler },
  { to: '/analysis', label: 'AI analysis', detail: 'Last saved weekly analysis', icon: Sparkles },
]

export function MorePage() {
  const mobile = useMedia(mobileMedia)
  const { theme, toggleTheme } = useOutletContext<ShellContext>()
  if (!mobile) return <Navigate to="/" replace />
  const ThemeIcon = theme === 'dark' ? Sun : Moon
  return (
    <div className="phone-page">
      <header className="phone-title">
        <h1>More</h1>
      </header>
      <nav className="phone-list" aria-label="More pages">
        {links.map(({ to, label, detail, icon: Icon }) => (
          <Link key={to} className="phone-row" to={to}>
            <span className="row-icon">
              <Icon size={20} aria-hidden="true" />
            </span>
            <span>
              <strong>{label}</strong>
              <span className="muted small">{detail}</span>
            </span>
            <ChevronRight size={20} className="row-end" aria-hidden="true" />
          </Link>
        ))}
      </nav>
      <div className="phone-list">
        <Link className="phone-row" to="/settings">
          <span className="row-icon">
            <Settings size={20} aria-hidden="true" />
          </span>
          <span>
            <strong>{isApp ? 'Settings and sync' : 'Settings'}</strong>
            <span className="muted small">
              {SyncStatus ? (
                <Suspense>
                  <SyncStatus />
                </Suspense>
              ) : (
                'AI connector and MCP'
              )}
            </span>
          </span>
          <ChevronRight size={20} className="row-end" aria-hidden="true" />
        </Link>
        <button type="button" className="phone-row" onClick={toggleTheme}>
          <span className="row-icon">
            <ThemeIcon size={20} aria-hidden="true" />
          </span>
          <span>
            <strong>{theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}</strong>
          </span>
        </button>
      </div>
      <p className="muted small credit">
        <a href="https://repdb.co" target="_blank" rel="noreferrer">
          Exercise data by RepDB (repdb.co)
        </a>
      </p>
    </div>
  )
}
