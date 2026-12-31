import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { isApp } from '../../api/client'
import { energyLevels, type DailyLog, type Measurement } from '../../api/contracts'
import { queries } from '../../api/queries'
import { Compared } from '../../components/tiles'
import { Button } from '../../components/ui'
import { formatValue, shortDate, workoutType } from '../../utils/format'
import { hoursText, nightTimes } from '../../utils/sleep'

/** How a value differs from the usual one, in words that take no side. */
function difference(value: number, usual: number, text: (value: number) => string) {
  if (value === usual) return 'Same as usual'
  return `${text(Math.abs(value - usual))} ${value > usual ? 'more' : 'less'} than usual`
}

function Row({ label, value, bar, children }: { label: string; value: string; bar?: ReactNode; children?: ReactNode }) {
  return (
    <div className="check-row">
      <dt>{label}</dt>
      <dd className="check-value">{value}</dd>
      {bar}
      {children && <dd className="check-note">{children}</dd>}
    </div>
  )
}

/** The words next to it already say it. Without a usual value there is nothing to measure against. */
function UsualBar({ value, usual }: { value: number; usual: number | null | undefined }) {
  if (usual == null) return null
  const most = Math.max(value, usual, 1)
  return (
    <dd className="check-bar" aria-hidden="true">
      <i style={{ '--part': value / most } as React.CSSProperties} />
      <b style={{ '--part': usual / most } as React.CSSProperties} />
    </dd>
  )
}

/** A saved check-in on a wide screen, beside the usual day. */
export function CheckInCard({
  log,
  metric,
  previous,
  isToday,
  onEdit,
}: {
  log: DailyLog
  metric: Measurement | null
  /** The weigh-in before this day's. */
  previous: Measurement | undefined
  isToday: boolean
  onEdit: () => void
}) {
  // The phone has no such average of its own. While it loads, or when it fails, the numbers stand alone.
  const usual = useQuery({ ...queries.usual(log.date), enabled: !isApp }).data
  const { sleepMinutes, steps, energy } = log
  const times = nightTimes(log)
  const usualSleep = sleepMinutes == null ? null : usual?.sleepMinutes
  const usualSteps = steps == null ? null : usual?.steps
  return (
    <section className="today-card panel" aria-label="Check-in">
      <header className="panel-heading">
        <h2>Check-in</h2>
        <Button variant="ghost" aria-label="Edit check-in" onClick={onEdit}>
          Edit
        </Button>
      </header>
      <dl className="check-rows">
        {sleepMinutes != null && (
          <Row label="Sleep" value={hoursText(sleepMinutes)} bar={<UsualBar value={sleepMinutes} usual={usualSleep} />}>
            {(usualSleep != null || times) && (
              <>
                {usualSleep != null && <span>{difference(sleepMinutes, usualSleep, hoursText)}</span>}
                {times && <span>{times}</span>}
              </>
            )}
          </Row>
        )}
        {steps != null && (
          <Row
            label={isToday ? 'Steps so far' : 'Steps'}
            value={formatValue(steps)}
            bar={<UsualBar value={steps} usual={usualSteps} />}
          >
            {/* A day that is not over cannot be short of steps yet. */}
            {usualSteps != null &&
              (isToday ? `Usual day: ${formatValue(usualSteps)}` : difference(steps, usualSteps, formatValue))}
          </Row>
        )}
        {energy && (
          <Row
            label="Energy"
            value={workoutType(energy)}
            bar={
              <dd className="energy-bars" aria-hidden="true">
                {energyLevels.map((level, index) => (
                  <i key={level} data-on={index <= energyLevels.indexOf(energy) || undefined} />
                ))}
              </dd>
            }
          />
        )}
        {metric && (
          <Row label="Weight" value={formatValue(metric.weightKg, 'kg')}>
            {previous && (
              <Compared
                now={metric.weightKg}
                before={previous.weightKg}
                unit="kg"
                when={`on ${shortDate(previous.date)}`}
              />
            )}
          </Row>
        )}
      </dl>
      {(usualSleep != null || usualSteps != null) && (
        <p className="check-key muted small">
          <b aria-hidden="true" />
          Usual is the average of the 7 days before.
        </p>
      )}
    </section>
  )
}
