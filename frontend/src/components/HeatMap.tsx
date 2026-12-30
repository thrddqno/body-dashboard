import { useLayoutEffect, useMemo, useRef } from 'react'
import { squares } from '../features/training-year/squares'
import { recordDate, shiftDate } from '../utils/format'

const pitch = 24
const size = 20
const top = 22
const steps: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }

/** One square per day and one column per week. Arrow keys move the chosen day. */
export function HeatMap({
  label,
  from,
  to,
  level,
  describe,
  selected,
  select,
}: {
  label: string
  from: string
  to: string
  /** From 0, nothing, to 4. */
  level: (date: string) => number
  describe: (date: string) => string
  selected?: string
  select: (date: string) => void
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const { dates, months, columns } = useMemo(() => squares(from, to), [from, to])
  const index = dates.findIndex(({ date }) => date === selected)
  const column = dates[index]?.column
  // Keeps the chosen day in view, starting with the latest one.
  useLayoutEffect(() => {
    const box = scroller.current!
    const x = (((column ?? columns) + 0.5) / columns) * box.scrollWidth
    if (x < box.scrollLeft + 40 || x > box.scrollLeft + box.clientWidth - 40) box.scrollLeft = x - box.clientWidth * 0.8
  }, [column, columns])
  return (
    <div className={`year-squares ${columns < 20 ? 'few-weeks' : ''}`}>
      <div className="year-weekdays muted" aria-hidden="true">
        <span>Mon</span>
        <span>Wed</span>
        <span>Fri</span>
      </div>
      <div
        className="year-scroll"
        ref={scroller}
        tabIndex={0}
        role="slider"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={dates.length - 1}
        aria-valuenow={index < 0 ? dates.length - 1 : index}
        aria-valuetext={selected ? `${recordDate(selected)}: ${describe(selected)}` : 'No day chosen'}
        onKeyDown={(event) => {
          const next =
            event.key === 'Home'
              ? from
              : event.key === 'End'
                ? to
                : steps[event.key] && shiftDate(selected ?? to, steps[event.key]!)
          if (!next) return
          event.preventDefault()
          if (next >= from && next <= to) select(next)
        }}
      >
        <svg
          viewBox={`0 0 ${columns * pitch} ${top + 7 * pitch}`}
          style={{ '--columns': columns } as React.CSSProperties}
          aria-hidden="true"
        >
          {months.map(({ label: month, column: at }) => (
            <text key={at} x={at * pitch} y={13}>
              {month}
            </text>
          ))}
          {dates.map(({ date, column: x, row }) => (
            <rect
              key={date}
              x={x * pitch + 2}
              y={top + row * pitch + 2}
              width={size}
              height={size}
              rx="4"
              className={`square-${level(date)} ${date === selected ? 'square-chosen' : ''}`}
              onClick={() => select(date)}
            >
              <title>{`${recordDate(date)}: ${describe(date)}`}</title>
            </rect>
          ))}
        </svg>
      </div>
    </div>
  )
}

export function HeatLegend({ less = 'Less', more = 'More' }: { less?: string; more?: string }) {
  return (
    <p className="year-legend muted small">
      {less}
      {[0, 1, 2, 3, 4].map((step) => (
        <span key={step} className={`legend-square square-${step}`} aria-hidden="true" />
      ))}
      {more}
    </p>
  )
}
