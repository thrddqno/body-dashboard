import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { energyLevels, type DailyLog, type Measurement } from '../../api/contracts'
import { queries } from '../../api/queries'
import { Compared } from '../../components/tiles'
import { Button } from '../../components/ui'
import { formatValue, shortDate, workoutType } from '../../utils/format'
import { hoursText, nightTimes } from '../../utils/sleep'
import { CheckInLink } from './CheckInLink'
import { checkedIn, dayPhrase, stillMissing } from './model'

/** Where the bars end. Fixed, so a day looks the same whatever the usual one is. */
const mostSleep = 600
const mostSteps = 10_000

/** How a value differs from the usual one, in words that take no side. */
function difference(value: number, usual: number, text: (value: number) => string) {
  if (value === usual) return 'Same as usual'
  return `${text(Math.abs(value - usual))} ${value > usual ? 'more' : 'less'} than usual`
}

function Row({
  label,
  value,
  bar,
  children,
}: {
  label: string
  value?: string
  bar?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="check-row">
      <dt>{label}</dt>
      <dd className={value == null ? 'check-value check-empty' : 'check-value'}>{value ?? 'Not yet'}</dd>
      {bar}
      {children && <dd className="check-note">{children}</dd>}
    </div>
  )
}

/** The words next to it already say it. */
function UsualBar({ value, usual, most }: { value?: number | null; usual?: number | null; most: number }) {
  const part = (amount: number) => ({ '--part': Math.min(amount / most, 1) }) as React.CSSProperties
  return (
    <dd className="check-bar" aria-hidden="true">
      {value != null && <i style={part(value)} />}
      {usual != null && <b style={part(usual)} />}
    </dd>
  )
}

/** A day's check-in beside the usual day, also while it is empty or still to come. */
export function CheckInCard({
  date,
  today,
  log,
  metric,
  previous,
}: {
  date: string
  today: string
  log: DailyLog | null
  metric: Measurement | null
  /** The weigh-in before this day's. */
  previous: Measurement | undefined
}) {
  // While it loads, or when it fails, the numbers stand alone.
  const usual = useQuery(queries.usual(date)).data
  const isToday = date === today
  const { sleepMinutes, steps, energy } = log ?? {}
  const times = log && nightTimes(log)
  const usualSleep = usual?.sleepMinutes
  const usualSteps = usual?.steps
  const started = metric != null || sleepMinutes != null || energy != null
  const done = checkedIn(log)
  const level = energy ? energyLevels.indexOf(energy) : -1
  return (
    <section className="check-card panel" aria-label="Check-in">
      <header className="panel-heading">
        <h2>Check-in</h2>
        {done && (
          <Button asChild variant="ghost">
            <CheckInLink date={date} today={today} aria-label="Edit check-in">
              Edit
            </CheckInLink>
          </Button>
        )}
      </header>
      <dl className="check-rows">
        <Row
          label="Sleep"
          value={sleepMinutes == null ? undefined : hoursText(sleepMinutes)}
          bar={<UsualBar value={sleepMinutes} usual={usualSleep} most={mostSleep} />}
        >
          {(usualSleep != null || times) && (
            <>
              {usualSleep != null && (
                <span>
                  {sleepMinutes == null
                    ? `Usual: ${hoursText(usualSleep)}`
                    : difference(sleepMinutes, usualSleep, hoursText)}
                </span>
              )}
              {times && <span>{times}</span>}
            </>
          )}
        </Row>
        <Row
          label={isToday ? 'Steps so far' : 'Steps'}
          value={steps == null ? undefined : formatValue(steps)}
          bar={<UsualBar value={steps} usual={usualSteps} most={mostSteps} />}
        >
          {/* A day that is not over cannot be short of steps yet. */}
          {usualSteps != null &&
            (isToday || steps == null
              ? `Usual day: ${formatValue(usualSteps)}`
              : difference(steps, usualSteps, formatValue))}
        </Row>
        <Row
          label="Energy"
          value={energy ? workoutType(energy) : undefined}
          bar={
            <dd className="energy-bars" aria-hidden="true">
              {energyLevels.map((name, index) => (
                <i key={name} data-on={index <= level || undefined} />
              ))}
            </dd>
          }
        />
        <Row label="Weight" value={metric ? formatValue(metric.weightKg, 'kg') : undefined}>
          {metric && previous ? (
            <Compared
              now={metric.weightKg}
              before={previous.weightKg}
              unit="kg"
              when={`on ${shortDate(previous.date)}`}
            />
          ) : (
            previous && `Last: ${formatValue(previous.weightKg, 'kg')}, ${shortDate(previous.date)}`
          )}
        </Row>
      </dl>
      {!done && (
        <>
          {started && <p className="muted small">{stillMissing(log, metric != null)}</p>}
          {date > today ? (
            <p className="muted small">{`You can check in ${dayPhrase(date, today)}.`}</p>
          ) : (
            <Button asChild>
              <CheckInLink date={date} today={today}>
                Check in
              </CheckInLink>
            </Button>
          )}
        </>
      )}
      <p className="check-key muted">
        {usualSleep != null || usualSteps != null ? (
          <>
            <b aria-hidden="true" />
            Usual is the average of the 7 days before. Bars end at 10 h and 10,000 steps.
          </>
        ) : (
          'Bars end at 10 h and 10,000 steps.'
        )}
      </p>
    </section>
  )
}
