import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import type { Workout } from '../api/contracts'
import { queries } from '../api/queries'
import { Empty, ErrorState, Loading, NotFound } from '../components/shared'
import { exercisesQuery } from '../features/exercises/catalog'
import { muscleHeat } from '../features/exercises/muscles'
import { monthRange, totals } from '../features/training-year/squares'
import { isRest } from '../features/workouts/rest'
import { dateLabel, durationText, isDate, localDate, workoutType } from '../utils/format'
import { drawMonth, drawMonthPoster, drawYear, drawYearPoster, type MonthCard, type YearCard } from './calendarCards'
import {
  drawDay,
  drawSteps,
  drawWeekBars,
  drawWeekDays,
  setsOf,
  weekLabel,
  type DayCard,
  type WeekCard,
} from './dayCards'
import { liftedQuery } from './lifted'
import { drawLifted, type LiftedCard } from './liftedCard'
import { drawRecordList, drawTopRecords } from './recordCards'
import { heaviestSet, weekOf, type SetRecord } from './rules'
import { ShareCards, ShareScreen, type ShareCard } from './ShareScreen'

const plural = (count: number, one: string) => `${count.toLocaleString('en-PH')} ${one}${count === 1 ? '' : 's'}`
const completed = (workouts: Workout[]) =>
  workouts.filter((workout) => workout.status === 'COMPLETED' && !isRest(workout.workoutType))
const recordsIn = (workouts: Workout[]) => completed(workouts).reduce((sum, workout) => sum + workout.newRecords, 0)

type Loaded = { isError: boolean; error: Error | null; isPending: boolean; refetch: () => unknown }
/** The screen while something is still loading or has failed, or null once everything is there. */
function waiting(title: string, needed: Loaded[]) {
  const failed = needed.find((query) => query.isError)
  if (!failed && !needed.some((query) => query.isPending)) return null
  return (
    <ShareScreen title={title}>
      {failed ? (
        <ErrorState error={failed.error!} retry={() => void failed.refetch()} />
      ) : (
        <Loading label="Preparing cards" />
      )}
    </ShareScreen>
  )
}
const nothing = (title: string, message: string) => (
  <ShareScreen title={title}>
    <Empty message={message} />
  </ShareScreen>
)

/** The "I lifted" card, or none for a small total. It is ready before the cards show, so they do not move. */
function useLifted(volumeKg: number | undefined, date: string) {
  const lifted = useQuery({ ...liftedQuery(volumeKg ?? 0, date), enabled: volumeKg != null })
  const cards = (card: Omit<LiftedCard, 'lifted' | 'volumeKg'>): ShareCard[] => {
    const found = lifted.data
    if (!found || volumeKg == null) return []
    return [
      {
        name: 'I lifted',
        draw: (canvas, scale, sticker) => drawLifted(canvas, scale, sticker, { ...card, lifted: found, volumeKg }),
      },
    ]
  }
  // Without its picture there is just no such card.
  return { loading: { ...lifted, isError: false }, cards }
}

function Day({ date }: { date: string }) {
  const log = useQuery(queries.dailyLog(date))
  const workouts = useQuery(queries.workouts({ from: date, to: date }))
  const today = date === localDate()
  const title = today ? 'Share today' : `Share ${dateLabel(date, { month: 'short', day: 'numeric' })}`
  const wait = waiting(title, [log, workouts])
  if (wait) return wait
  const done = completed(workouts.data!)
  const sets = done.reduce((sum, workout) => sum + workout.sets, 0)
  const minutes = done.reduce((sum, workout) => sum + (workout.durationMinutes ?? 0), 0)
  const card: DayCard = {
    date,
    today,
    workout: done.length
      ? {
          name: done.map((workout) => workoutType(workout.workoutType)).join(' + '),
          facts: [sets && plural(sets, 'set'), minutes && durationText(minutes)].filter(Boolean).join(' · '),
        }
      : null,
    sleepMinutes: log.data?.sleepMinutes ?? null,
    steps: log.data?.steps ?? null,
    energy: log.data?.energy ?? null,
  }
  if (!card.workout && card.sleepMinutes == null && card.steps == null && !card.energy)
    return nothing(title, 'Nothing logged on this day.')
  const cards: ShareCard[] = [
    { name: 'My day', draw: (canvas, scale, sticker) => drawDay(canvas, scale, sticker, card) },
  ]
  if (card.steps)
    cards.push({ name: 'Steps', draw: (canvas, scale, sticker) => drawSteps(canvas, scale, sticker, card) })
  return <ShareCards title={title} cards={cards} />
}

function Week({ date }: { date: string }) {
  const { start, end } = weekOf(date)
  const today = localDate()
  const range = { from: start, to: end }
  const days = useQuery(queries.days(range))
  const training = useQuery(queries.trainingDays(range))
  const weekly = useQuery(queries.weekly(date))
  const sum = training.data && totals(training.data.days)
  const lifted = useLifted(sum?.volumeKg, start)
  const title = start <= today && today <= end ? 'Share this week' : `Share ${weekLabel(start)}`
  const wait = waiting(title, [days, training, weekly, lifted.loading])
  if (wait) return wait
  const counts = weekly.data!.training
  const workouts = counts.completedWorkouts + counts.extraWorkouts
  if (!workouts) return nothing(title, 'No workouts done in this week.')
  const card: WeekCard = {
    start,
    current: today <= end,
    days: days.data!,
    sets: new Map(training.data!.days.map((day) => [day.date, day.sets])),
    volumeKg: sum!.volumeKg,
    workouts,
    planned: end < today && !counts.extraWorkouts ? counts.completedWorkouts + counts.missedWorkouts : null,
  }
  return (
    <ShareCards
      title={title}
      cards={[
        { name: 'Bars', draw: (canvas, scale, sticker) => drawWeekBars(canvas, scale, sticker, card) },
        { name: 'Days', draw: (canvas, scale, sticker) => drawWeekDays(canvas, scale, sticker, card) },
        ...lifted.cards({
          label: weekLabel(start),
          facts: `${plural(workouts, 'workout')} · ${plural(setsOf(card), 'set')}`,
        }),
      ]}
    />
  )
}

/** A month such as 2026-12, or a year. */
function Period({ period }: { period: string }) {
  const month = period.length === 7
  const range = month ? monthRange(period) : { from: `${period}-01-01`, to: `${period}-12-31` }
  const training = useQuery(queries.trainingDays(range))
  const workouts = useQuery(queries.workouts(range))
  const catalog = useQuery(exercisesQuery)
  const sum = training.data && totals(training.data.days)
  const lifted = useLifted(sum?.volumeKg, range.from)
  const name = month ? dateLabel(range.from, { month: 'long', year: 'numeric' }) : period
  const title = `Share ${name}`
  // The exercise list may be missing, which only leaves out some muscles.
  const wait = waiting(title, [training, workouts, { ...catalog, isError: false }, lifted.loading])
  if (wait) return wait
  const { days } = training.data!
  if (!days.length) return nothing(title, `No training logged in ${name}.`)
  const records = recordsIn(workouts.data!)
  const heat = muscleHeat(completed(workouts.data!).flatMap((workout) => workout.exercises)).heat
  const monthCard: MonthCard = { month: period, days, heat, records }
  const yearCard: YearCard = { year: period, current: period === localDate().slice(0, 4), days, records }
  const cards: ShareCard[] = month
    ? [
        { name: 'Calendar', draw: (canvas, scale, sticker) => drawMonth(canvas, scale, sticker, monthCard) },
        { name: 'Poster', draw: (canvas, scale, sticker) => drawMonthPoster(canvas, scale, sticker, monthCard) },
      ]
    : [
        { name: 'Calendar', draw: (canvas, scale, sticker) => drawYear(canvas, scale, sticker, yearCard) },
        { name: 'Poster', draw: (canvas, scale, sticker) => drawYearPoster(canvas, scale, sticker, yearCard) },
      ]
  const facts = `${plural(sum!.days, 'day')} · ${plural(sum!.sets, 'set')}`
  return <ShareCards title={title} cards={[...cards, ...lifted.cards({ label: name, facts })]} />
}

export function ShareRecords() {
  const workouts = useQuery(queries.workouts())
  const title = 'Share records'
  const wait = waiting(title, [workouts])
  if (wait) return wait
  const done = completed(workouts.data!)
  const names = [...new Set(done.flatMap((workout) => workout.exercises.map((exercise) => exercise.exerciseName)))]
  const sets = names
    .map((name) => heaviestSet(done, name))
    .filter((set): set is SetRecord => set != null)
    .sort((a, b) => b.weightKg - a.weightKg || b.reps - a.reps)
  if (!sets.length) return nothing(title, 'Your records show here after your first workout.')
  const card = { date: localDate(), sets }
  return (
    <ShareCards
      title={title}
      cards={[
        { name: 'Top 3', draw: (canvas, scale, sticker) => drawTopRecords(canvas, scale, sticker, card) },
        { name: 'List', draw: (canvas, scale, sticker) => drawRecordList(canvas, scale, sticker, card) },
      ]}
    />
  )
}

export function ShareDay() {
  const { date = '' } = useParams()
  return isDate(date) ? <Day date={date} /> : <NotFound />
}
export function ShareWeek() {
  const { date = '' } = useParams()
  return isDate(date) ? <Week date={date} /> : <NotFound />
}
export function SharePeriod() {
  const { period = '' } = useParams()
  const valid = isDate(period.length === 4 ? `${period}-01-01` : `${period}-01`)
  return valid ? <Period period={period} /> : <NotFound />
}
