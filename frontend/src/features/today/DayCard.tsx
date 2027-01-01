import { Ellipsis } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { Fragment, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui'
import { ExerciseFigure } from '../exercises/ExerciseFigure'

type MenuItem = { label: string; onSelect: () => void }

function Menu({ items }: { items: MenuItem[] }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button className="icon-button card-menu" aria-label="More for this workout">
          <Ellipsis size={20} aria-hidden="true" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={5} className="select-popup">
          {items.map(({ label, onSelect }) => (
            <DropdownMenu.Item key={label} className="select-option" onSelect={onSelect}>
              {label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

export const LinkButton = ({ to, primary, children }: { to: string; primary?: boolean; children: ReactNode }) => (
  <Button asChild variant={primary ? 'primary' : 'secondary'} className={primary ? 'hero-action' : ''}>
    <Link to={to}>{children}</Link>
  </Button>
)

/**
 * The main card of a day. Every state fills the same places, so nothing moves when the day changes. On a phone the main
 * button comes before the details, in the page's order too, so screen readers and the keyboard follow what is seen.
 */
export function DayCard({
  tone,
  label,
  title,
  text,
  figure,
  children,
  main,
  secondary,
  note,
  menu = [],
  footer,
  footerAction,
  mobile,
}: {
  tone: 'plan' | 'missed' | 'done'
  label: ReactNode
  /** One or two lines. */
  title: (string | null | undefined | false)[]
  text: ReactNode
  figure?: string
  children?: ReactNode
  main?: ReactNode
  secondary?: ReactNode
  /** The button for a note. */
  note?: ReactNode
  menu?: MenuItem[]
  footer?: ReactNode
  footerAction?: ReactNode
  mobile: boolean
}) {
  const more = menu.length > 0 && <Menu items={menu} />
  return (
    <section className={`day-card hero hero-${tone}`} aria-label="Workout">
      {figure && <ExerciseFigure name={figure} fallback />}
      <p className="hero-label">{label}</p>
      <div className="day-card-head">
        <h2>
          {title.filter(Boolean).map((line) => (
            <Fragment key={String(line)}>
              <span>{line}</span>{' '}
            </Fragment>
          ))}
        </h2>
        <p>{text}</p>
      </div>
      {mobile && main}
      {children && <div className="day-card-body">{children}</div>}
      {(secondary || note || more || (!mobile && main)) && (
        <div className="day-card-actions">
          {!mobile && main}
          {secondary}
          {note}
          {more}
        </div>
      )}
      <div className="day-card-foot">
        <span>{footer}</span>
        {footerAction}
      </div>
    </section>
  )
}

/** A figure, a name and what to do or what was done. */
export function ExerciseRows({ items, label }: { items: { name: string; text: string }[]; label: string }) {
  return (
    <ol className="exercise-rows" aria-label={label}>
      {items.map(({ name, text }, index) => (
        <li key={`${name}-${index}`}>
          <ExerciseFigure name={name} fallback />
          <strong>{name}</strong>
          {text && <span>{text}</span>}
        </li>
      ))}
    </ol>
  )
}

/** Figures with their names, for a workout that is not today's to do. */
export function ExercisePreview({ title, names }: { title: string; names: string[] }) {
  return (
    <div className="exercise-preview">
      <h3>{title}</h3>
      <ul>
        {names.map((name, index) => (
          <li key={`${name}-${index}`}>
            <ExerciseFigure name={name} fallback />
            {name}
          </li>
        ))}
      </ul>
    </div>
  )
}
