import { ArrowLeft, ArrowRight, CircleAlert, RotateCcw } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import type { WorkoutStatus } from '../api/contracts'
import type { Tab } from '../app/navigation'
import { statusOptions } from '../features/workouts/status'
import { Badge, Button } from './ui'

/** Returns to where you were, or to the parent screen when a widget or notification opened this one. */
function BackButton({ to }: { to: string }) {
  const navigate = useNavigate()
  return (
    <Button asChild variant="ghost" className="icon-button page-back">
      <Link
        to={to}
        aria-label="Back"
        onClick={(event) => {
          if (!(window.history.state as { idx?: number } | null)?.idx) return
          event.preventDefault()
          void navigate(-1)
        }}
      >
        <ArrowLeft size={24} aria-hidden="true" />
      </Link>
    </Button>
  )
}

export function PageHeader({
  back,
  context,
  title,
  description,
  tabs,
  action,
}: {
  /** The parent screen, for a back button. */
  back?: string
  context?: string
  title: string
  description?: ReactNode
  /** The section's equal views, under its title. */
  tabs?: readonly Tab[]
  action?: ReactNode
}) {
  return (
    <header className="page-header">
      {back && <BackButton to={back} />}
      <div className="page-heading">
        {context && <p className="eyebrow">{context}</p>}
        <h1>{title}</h1>
        {description && <div className="page-description">{description}</div>}
      </div>
      {action && <div className="page-action">{action}</div>}
      {tabs && (
        <nav className="section-tabs" aria-label={`${title} views`}>
          {tabs.map(({ to, label }) => (
            <NavLink key={to} to={to} end>
              {label}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  )
}

export function Panel({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title: string
  subtitle?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`panel ${className}`}>
      <header className="panel-heading">
        <div>
          <h2>{title}</h2>
          {subtitle && <div className="muted small panel-subtitle">{subtitle}</div>}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

export function Loading({ label = 'Loading', compact = false }: { label?: string; compact?: boolean }) {
  return (
    <div className={`loading ${compact ? 'loading-compact' : ''}`} role="status">
      <span className="sr-only">{label}…</span>
      <span className="skeleton" />
      <span className="skeleton" />
      <span className="skeleton" />
    </div>
  )
}

export function Empty({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <p>{message}</p>
      {action}
    </div>
  )
}

export function ErrorState({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="error-state">
      <div role="alert">
        <CircleAlert size={17} />
        <span>{error instanceof Error ? error.message : 'The request failed.'}</span>
      </div>
      <Button onClick={retry}>
        <RotateCcw size={14} />
        Retry
      </Button>
    </div>
  )
}

export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link className="text-link" to={to}>
      {children}
      <ArrowRight size={15} aria-hidden="true" />
    </Link>
  )
}

export function Status({ status, done = false }: { status: WorkoutStatus; done?: boolean }) {
  return (
    <Badge tone={status === 'COMPLETED' ? 'success' : status === 'MISSED' ? 'amber' : 'neutral'}>
      <span className="status-dot" aria-hidden="true" />
      {done && status === 'COMPLETED' ? 'Done' : statusOptions.find((option) => option.value === status)?.label}
    </Badge>
  )
}

export function NotFound({
  title = 'Page not found',
  message = 'This address does not match a page.',
}: {
  title?: string
  message?: string
}) {
  return (
    <>
      <PageHeader
        context="Body Dashboard"
        title={title}
        action={
          <Button asChild variant="primary">
            <Link to="/">Back to Today</Link>
          </Button>
        }
      />
      <section className="panel">
        <Empty message={message} />
      </section>
    </>
  )
}
