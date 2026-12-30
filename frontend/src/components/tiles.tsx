import { ArrowDown, ArrowUp, Equal, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { formatValue } from '../utils/format'

/** Tiles of different sizes in one grid. The first thing to read is `lead`. */
export function Tiles({ label, pair, children }: { label: string; pair?: boolean; children: ReactNode }) {
  return (
    <section className={`tiles ${pair ? 'tiles-pair' : ''}`} aria-label={label}>
      {children}
    </section>
  )
}

export function Tile({
  title,
  icon: Icon,
  value,
  unit = '',
  size,
  onOpen,
  open,
  children,
}: {
  title: string
  icon?: LucideIcon
  value: number | string | null | undefined
  unit?: string
  size?: 'lead' | 'wide'
  /** Makes the whole tile a button. */
  onOpen?: () => void
  open?: boolean
  children?: ReactNode
}) {
  return (
    <section className={`tile ${size ? `tile-${size}` : ''}`}>
      <h2>
        {onOpen ? (
          <button type="button" className="tile-button" aria-pressed={open} onClick={onOpen}>
            {title}
          </button>
        ) : (
          title
        )}
        {Icon && <Icon size={18} className="panel-icon" aria-hidden="true" />}
      </h2>
      {value == null ? (
        <p className="tile-empty muted">Not recorded</p>
      ) : (
        <p className="tile-value">
          {typeof value === 'number' ? formatValue(value) : value}
          {unit && <small>{unit === '%' ? unit : ` ${unit}`}</small>}
        </p>
      )}
      {children}
    </section>
  )
}

/**
 * How a value compares with an earlier one, in words. It takes no side: a lower weight or a shorter workout can be good
 * or bad.
 */
export function Compared({
  now,
  before,
  unit,
  when,
}: {
  now: number | null | undefined
  before: number | null | undefined
  unit?: string
  /** Follows the earlier value, such as "last week". */
  when: string
}) {
  if (before == null) return null
  const then = `${formatValue(before, unit)} ${when}`
  if (now == null) return <p className="compared">{then}</p>
  const [Icon, text] =
    now === before
      ? [Equal, `Same as ${when.replace(/^on /, '')}`]
      : now > before
        ? [ArrowUp, `Up from ${then}`]
        : [ArrowDown, `Down from ${then}`]
  return (
    <p className="compared">
      <Icon size={14} aria-hidden="true" />
      <span>{text}</span>
    </p>
  )
}

/** The same comparison as two bars. The words next to it already say it. */
export function CompareBars({ rows }: { rows: { label: string; value: number | null | undefined }[] }) {
  const most = Math.max(0, ...rows.map(({ value }) => value ?? 0))
  if (!most || rows.some(({ value }) => value == null)) return null
  return (
    <div className="compare-bars" aria-hidden="true">
      {rows.map(({ label, value }) => (
        <div key={label}>
          <span>{label}</span>
          <i style={{ '--part': value! / most } as React.CSSProperties} />
        </div>
      ))}
    </div>
  )
}
