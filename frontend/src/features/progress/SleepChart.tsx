import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { SleepTiming } from '../../api/contracts'
import { recordDate, shiftDate, shortDate } from '../../utils/format'
import { clockText, nightText } from '../../utils/sleep'

const label = { fill: 'var(--muted)', fontSize: 'var(--fs-label)' }

/** Minutes from midnight at the start of the day of waking up, so an evening is negative. */
const position = (date: string, time: string) => (Date.parse(`${time}Z`) - Date.parse(`${date}T00:00:00Z`)) / 60_000

function hourText(minutes: number) {
  const hour = (minutes / 60 + 24) % 24
  // A normal space would let the axis wrap it.
  return clockText(`${String(hour).padStart(2, '0')}:00`).replace(':00 ', '\u00a0')
}

/** One bar per night from falling asleep to waking up, earlier at the top. A night without both times is a gap. */
export default function SleepChart({ timing }: { timing: SleepTiming }) {
  const byDate = new Map(timing.nights.map((night) => [night.date, night]))
  const points = []
  for (let date = timing.from; date <= timing.to; date = shiftDate(date, 1)) {
    const night = byDate.get(date)
    const span =
      night?.sleepStart && night.wakeTime ? [position(date, night.sleepStart), position(date, night.wakeTime)] : null
    points.push({ date, span })
  }
  const ends = points.flatMap(({ span }) => span ?? [])
  const step = Math.max(...ends) - Math.min(...ends) > 14 * 60 ? 240 : 120
  const first = Math.floor(Math.min(...ends) / step) * step
  const last = Math.ceil(Math.max(...ends) / step) * step
  const ticks = Array.from({ length: (last - first) / step + 1 }, (_, index) => first + index * step)
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart
          data={points}
          title="Time asleep each night, from sleep time to wake time"
          margin={{ top: 8, right: 14, left: 0, bottom: 0 }}
        >
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis
            dataKey="date"
            tickFormatter={shortDate}
            tick={label}
            axisLine={false}
            tickLine={false}
            minTickGap={16}
            tickMargin={8}
          />
          <YAxis
            reversed
            width={54}
            domain={[first, last]}
            ticks={ticks}
            interval={0}
            tickFormatter={hourText}
            tick={label}
            axisLine={false}
            tickLine={false}
            tickMargin={5}
          />
          <Tooltip
            isAnimationActive={false}
            cursor={{ fill: 'var(--accent-soft)', opacity: 0.5 }}
            content={({ active, label: date }) => {
              const night = active && byDate.get(String(date))
              return night ? (
                <div className="chart-tip">
                  <strong>{recordDate(night.date)}</strong>
                  <span>{nightText(night)}</span>
                </div>
              ) : null
            }}
          />
          <Bar dataKey="span" fill="var(--accent)" radius={4} maxBarSize={20} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
