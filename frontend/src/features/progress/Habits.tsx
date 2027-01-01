import { useQuery } from '@tanstack/react-query'
import type { Habit, HabitDay, HabitType } from '../../api/contracts'
import { queries } from '../../api/queries'
import { ErrorState, Loading, Panel, TextLink } from '../../components/shared'
import { Badge, Disclosure } from '../../components/ui'
import { dateRange, durationText, formatValue, recordDate, workoutType } from '../../utils/format'
import { clockOf, clockText, lateReasonText } from '../../utils/sleep'

const clock = (time: string | undefined) => clockText(clockOf(time))
const withTarget = (actual: string, target: string) => `${actual}, target ${target}`

const kinds: Record<HabitType, { name: string; found: (count: string) => string; day: (day: HabitDay) => string }> = {
  LATE_BEDTIME: {
    name: 'Late bedtime',
    found: (count) => `${count} recorded nights were more than 1 h past your target.`,
    day: (day) =>
      withTarget(clock(day.sleepStart), clock(day.targetBedtime)) +
      (day.lateReason ? ` (${lateReasonText(day.lateReason).toLowerCase()})` : ''),
  },
  IRREGULAR_WAKE: {
    name: 'Irregular wake time',
    found: (count) => `${count} recorded mornings were more than 1 h from your target.`,
    day: (day) => withTarget(clock(day.wakeTime), clock(day.targetWakeTime)),
  },
  SHORT_SLEEP: {
    name: 'Short sleep',
    found: (count) => `${count} recorded nights were under 6 h, two or more in a row.`,
    day: (day) => durationText(day.sleepMinutes!) || '0 min',
  },
  LOW_STEPS: {
    name: 'Low steps',
    found: (count) => `${count} recorded days were below your target.`,
    day: (day) => withTarget(formatValue(day.steps), formatValue(day.targetSteps)),
  },
  MISSED_WORKOUTS: {
    name: 'Missed workouts',
    found: (count) => `${count} scheduled workouts were missed and not made up.`,
    day: (day) => workoutType(day.workoutType!),
  },
}
const trends = { NEW: 'New', CONTINUING: 'Continuing', IMPROVING: 'Improving' } as const
const names = (habits: Habit[]) => habits.map(({ type }) => kinds[type].name.toLowerCase()).join(', ')

function ActiveHabit({ habit: { type, trend, current } }: { habit: Habit }) {
  const { name, found, day } = kinds[type]
  return (
    <li>
      <h3>
        {name}
        {trend && trend in trends && (
          <Badge tone={trend === 'IMPROVING' ? 'success' : 'amber'}>{trends[trend as keyof typeof trends]}</Badge>
        )}
      </h3>
      <p>{found(`${current.days.length} of ${current.daysWithData}`)}</p>
      <Disclosure label={`Show days for ${name.toLowerCase()}`}>
        <dl className="stat-rows">
          {current.days.map((item) => (
            <div key={item.date}>
              <dt>{recordDate(item.date)}</dt>
              <dd>{day(item)}</dd>
            </div>
          ))}
        </dl>
      </Disclosure>
    </li>
  )
}

/** Repeated habits of the last 7 days, as the server found them. */
export function Habits() {
  const habits = useQuery(queries.habits())
  const targets = useQuery(queries.habitTargets())
  if (habits.isPending) return <Loading label="Loading habits" />
  if (habits.isError) return <ErrorState error={habits.error} retry={() => void habits.refetch()} />
  const all = habits.data?.habits
  if (!all?.length) return null
  const active = all.filter((habit) => habit.status === 'ACTIVE')
  const unknown = all.filter((habit) => habit.status === 'NOT_ENOUGH_DATA')
  const resolved = all.filter((habit) => habit.trend === 'RESOLVED')
  const { from, to } = all[0]!.current
  return (
    <Panel title="Habits" subtitle={dateRange(from, to)} className="habits">
      {active.length ? (
        <ul>
          {active.map((habit) => (
            <ActiveHabit key={habit.type} habit={habit} />
          ))}
        </ul>
      ) : (
        unknown.length < all.length && <p>No repeated habits found.</p>
      )}
      {resolved.length > 0 && <p className="small">{`Resolved since the week before: ${names(resolved)}.`}</p>}
      {unknown.length > 0 && <p className="muted small">{`Not enough data to tell: ${names(unknown)}.`}</p>}
      {targets.data?.length === 0 && <TextLink to="/you/goals">Set sleep and step targets</TextLink>}
    </Panel>
  )
}
