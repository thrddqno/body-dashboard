import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Share2 } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { isApp } from '../api/client'
import type { TrainingDay } from '../api/contracts'
import { queries } from '../api/queries'
import { trainingTabs } from '../app/navigation'
import { Empty, ErrorState, Loading, PageHeader } from '../components/shared'
import { Button, Choices, Disclosure, Table } from '../components/ui'
import { bestOf, level, rangeOf, squares, totals, type Metric } from '../features/training-year/squares'
import { dateLabel, formatValue, fullDate, localDate, recordDate, workoutType } from '../utils/format'

const pitch = 24
const size = 20
const top = 22

const amounts = (day: { sets: number; volumeKg: number }) =>
  `${formatValue(day.sets)} ${day.sets === 1 ? 'set' : 'sets'}, ${formatValue(Math.round(day.volumeKg))} kg lifted`

function Squares(props: {
  from: string
  to: string
  days: TrainingDay[]
  metric: Metric
  selected?: string
  select: (date: string) => void
}) {
  const { from, to, days, metric, selected, select } = props
  const scroller = useRef<HTMLDivElement>(null)
  const { dates, months, columns } = useMemo(() => squares(from, to), [from, to])
  const byDate = new Map(days.map((day) => [day.date, day]))
  const best = bestOf(days, metric)
  const chosen = dates.find(({ date }) => date === selected)
  // Keeps the chosen day in view, starting with the latest one.
  useLayoutEffect(() => {
    const box = scroller.current!
    const x = (((chosen?.column ?? columns) + 0.5) / columns) * box.scrollWidth
    if (x < box.scrollLeft + 40 || x > box.scrollLeft + box.clientWidth - 40) box.scrollLeft = x - box.clientWidth * 0.8
  }, [chosen?.column, columns])
  return (
    <div className="year-squares">
      <div className="year-weekdays muted" aria-hidden="true">
        <span>Mon</span>
        <span>Wed</span>
        <span>Fri</span>
      </div>
      <div className="year-scroll" ref={scroller}>
        <svg
          viewBox={`0 0 ${columns * pitch} ${top + 7 * pitch}`}
          style={{ '--columns': columns } as React.CSSProperties}
          role="img"
          aria-label={`${days.length} training days from ${recordDate(from)} to ${recordDate(to)}`}
        >
          {months.map(({ label, column }) => (
            <text key={column} x={column * pitch} y={13}>
              {label}
            </text>
          ))}
          {dates.map(({ date, column, row }) => {
            const day = byDate.get(date)
            return (
              <rect
                key={date}
                x={column * pitch + 2}
                y={top + row * pitch + 2}
                width={size}
                height={size}
                rx="4"
                className={`square-${level(day, best, metric)} ${date === selected ? 'square-chosen' : ''}`}
                onClick={() => select(date)}
              >
                <title>{`${recordDate(date)}: ${day ? amounts(day) : 'no training'}`}</title>
              </rect>
            )
          })}
        </svg>
      </div>
    </div>
  )
}

function Day({ date, day }: { date: string; day?: TrainingDay }) {
  const workouts = useQuery({ ...queries.workouts({ from: date, to: date }), enabled: Boolean(day) })
  const done = (workouts.data ?? []).filter((workout) => workout.status === 'COMPLETED' && workout.exercises.length > 0)
  return (
    <div className="year-day" aria-live="polite">
      <strong>{fullDate(date)}</strong>
      <p className="muted">{day ? amounts(day) : 'No training'}</p>
      {day &&
        done.map((workout) => (
          <Button asChild key={workout.id}>
            <Link to={`/training/workouts/${workout.id}`}>View {workoutType(workout.workoutType)}</Link>
          </Button>
        ))}
    </div>
  )
}

function MonthTable({ days }: { days: TrainingDay[] }) {
  const months = [...new Set(days.map((day) => day.date.slice(0, 7)))].reverse()
  return (
    <Disclosure label="Month by month">
      <Table label="Training by month">
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Days</th>
            <th scope="col">Sets</th>
            <th scope="col">Kg lifted</th>
          </tr>
        </thead>
        <tbody>
          {months.map((month) => {
            const sum = totals(days.filter((day) => day.date.startsWith(month)))
            return (
              <tr key={month}>
                <th scope="row">{dateLabel(`${month}-01`, { month: 'short', year: 'numeric' })}</th>
                <td>{sum.days}</td>
                <td>{formatValue(sum.sets)}</td>
                <td>{formatValue(sum.volumeKg)}</td>
              </tr>
            )
          })}
        </tbody>
      </Table>
    </Disclosure>
  )
}

export function TrainingYearPage() {
  const today = localDate()
  const [year, setYear] = useState('')
  const [metric, setMetric] = useState<Metric>('sets')
  const [picked, setPicked] = useState<string | null>(null)
  const range = rangeOf(year, today)
  const training = useQuery({ ...queries.trainingDays(range), placeholderData: (before) => before })
  const days = training.data?.days.filter((day) => day.date >= range.from && day.date <= range.to) ?? []
  const selected = picked ?? days.at(-1)?.date
  const before = days.filter((day) => selected && day.date < selected).at(-1)
  const after = days.find((day) => selected && day.date > selected)
  const first = Number(training.data?.firstDate?.slice(0, 4) ?? today.slice(0, 4))
  const years = Array.from({ length: Number(today.slice(0, 4)) - first + 1 }, (_, index) =>
    String(Number(today.slice(0, 4)) - index),
  )
  const sum = totals(days)
  const month = selected?.slice(0, 7)
  return (
    <>
      <PageHeader title="Training" tabs={trainingTabs} />
      {training.isError ? (
        <ErrorState error={training.error} retry={() => void training.refetch()} />
      ) : !training.data ? (
        <Loading label="Loading training" />
      ) : !training.data.firstDate ? (
        <Empty message="Your training days show here after your first workout." />
      ) : (
        <div className="training-year">
          <div className="year-controls">
            <Choices
              label="Show"
              value={metric}
              options={[
                { value: 'sets', label: 'Sets' },
                { value: 'volumeKg', label: 'Kg lifted' },
              ]}
              onChange={(value) => setMetric(value!)}
            />
            <select
              className="control"
              aria-label="Period"
              value={year}
              onChange={(event) => {
                setYear(event.target.value)
                setPicked(null)
              }}
            >
              <option value="">Last 12 months</option>
              {years.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>
          <dl className="year-totals">
            {[
              ['Training days', sum.days],
              ['Sets', sum.sets],
              ['Kg lifted', sum.volumeKg],
            ].map(([label, value]) => (
              <div key={label}>
                <dd>{formatValue(value as number)}</dd>
                <dt className="muted small">{label}</dt>
              </div>
            ))}
          </dl>
          <section className="panel year-panel" aria-label="Day by day">
            <Squares key={range.from} {...range} days={days} metric={metric} selected={selected} select={setPicked} />
            <p className="year-legend muted small" aria-hidden="true">
              Less
              {[0, 1, 2, 3, 4].map((step) => (
                <span key={step} className={`legend-square square-${step}`} />
              ))}
              More
            </p>
            <div className="year-picked">
              <Button
                className="icon-button"
                aria-label="Training day before"
                disabled={!before}
                onClick={() => setPicked(before!.date)}
              >
                <ChevronLeft size={22} aria-hidden="true" />
              </Button>
              {selected ? (
                <Day date={selected} day={days.find((day) => day.date === selected)} />
              ) : (
                <p className="muted">No training in this period.</p>
              )}
              <Button
                className="icon-button"
                aria-label="Training day after"
                disabled={!after}
                onClick={() => setPicked(after!.date)}
              >
                <ChevronRight size={22} aria-hidden="true" />
              </Button>
            </div>
          </section>
          {isApp && month && days.some((day) => day.date.startsWith(month)) && (
            <Button asChild>
              <Link to={`/training/year/${month}?share`}>
                <Share2 size={18} aria-hidden="true" />
                Share {dateLabel(`${month}-01`, { month: 'long', year: 'numeric' })}
              </Link>
            </Button>
          )}
          {days.length > 0 && <MonthTable days={days} />}
          <p className="muted small">
            Every logged set counts, warm-ups too. Stronger color means closer to your best day.
          </p>
        </div>
      )}
    </>
  )
}
