import { useQuery } from '@tanstack/react-query'
import { CalendarCheck, ChevronLeft, ChevronRight, Share2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { isApp } from '../api/client'
import type { TrainingDay } from '../api/contracts'
import { queries } from '../api/queries'
import { trainingTabs } from '../app/navigation'
import { HeatLegend, HeatMap } from '../components/HeatMap'
import { Empty, ErrorState, Loading, PageHeader, Panel } from '../components/shared'
import { Tile, Tiles } from '../components/tiles'
import { Button, Choices, Table } from '../components/ui'
import { bestOf, level, rangeOf, totals, type Metric } from '../features/training-year/squares'
import { dateLabel, formatValue, fullDate, localDate, workoutType } from '../utils/format'

const amounts = (day: { sets: number; volumeKg: number }) =>
  `${formatValue(day.sets)} ${day.sets === 1 ? 'set' : 'sets'}, ${formatValue(Math.round(day.volumeKg))} kg lifted`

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
    <Panel title="Month by month">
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
                <th scope="row">
                  <Link className="table-link" to={`/training/history?month=${month}`}>
                    {dateLabel(`${month}-01`, { month: 'short', year: 'numeric' })}
                    <ChevronRight size={14} aria-hidden="true" />
                  </Link>
                </th>
                <td>{sum.days}</td>
                <td>{formatValue(sum.sets)}</td>
                <td>{formatValue(sum.volumeKg)}</td>
              </tr>
            )
          })}
        </tbody>
      </Table>
    </Panel>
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
  const byDate = new Map(days.map((day) => [day.date, day]))
  const best = bestOf(days, metric)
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
          <Tiles label="Totals">
            <Tile title="Training days" icon={CalendarCheck} value={sum.days} size="lead">
              <p className="small">{year || 'Last 12 months'}</p>
            </Tile>
            <Tile title="Sets" value={sum.sets} />
            <Tile title="Kg lifted" value={sum.volumeKg} />
          </Tiles>
          <section className="panel year-panel" aria-label="Day by day">
            <HeatMap
              key={range.from}
              {...range}
              label="Training by day"
              level={(date) => level(byDate.get(date), best, metric)}
              describe={(date) => {
                const day = byDate.get(date)
                return day ? amounts(day) : 'no training'
              }}
              selected={selected}
              select={setPicked}
            />
            <HeatLegend />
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
          {isApp && month && days.length > 0 && (
            <nav className="share-links" aria-label="Share">
              <Button asChild>
                <Link to={`/training/year/${month}?share`}>
                  <Share2 size={18} aria-hidden="true" />
                  Share {dateLabel(`${month}-01`, { month: 'long' })}
                </Link>
              </Button>
              <Button asChild>
                <Link to={`/training/year/${month.slice(0, 4)}?share`}>
                  <Share2 size={18} aria-hidden="true" />
                  Share {month.slice(0, 4)}
                </Link>
              </Button>
              <Button asChild>
                <Link to="/training/records?share">
                  <Share2 size={18} aria-hidden="true" />
                  Share records
                </Link>
              </Button>
            </nav>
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
