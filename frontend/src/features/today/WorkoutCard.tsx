import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, isApp } from '../../api/client'
import type { DashboardDay, TrainingPlan } from '../../api/contracts'
import { invalidateMoves, queries } from '../../api/queries'
import { ModalForm } from '../../components/ModalForm'
import { ErrorState, Loading, TextLink } from '../../components/shared'
import { Button } from '../../components/ui'
import { ValueDialog } from '../../components/ValueDialog'
import { useSave } from '../../hooks/useSave'
import { dateLabel, durationText, formatValue, shiftDate, shortTimestamp, workoutType } from '../../utils/format'
import { AiBadge } from '../analysis/AiBadge'
import { AnalysisMarkdown } from '../analysis/AnalysisMarkdown'
import { saveGuide } from '../session-guide/saveGuide'
import { DiscardWorkout } from '../workout-logger/DiscardWorkout'
import { forgotten, loggedSets, targetSets, type WorkoutDraft } from '../workout-logger/draft'
import { Elapsed } from '../workout-logger/Elapsed'
import { counted, highestTotal, setsText } from '../workouts/facts'
import { startUrl, workoutLogUrl } from '../workouts/links'
import { isActiveRecovery, isRest } from '../workouts/rest'
import { WorkoutValues } from '../workouts/WorkoutValues'
import { DayCard, ExercisePreview, ExerciseRows, LinkButton } from './DayCard'
import { CheckInLink } from './CheckInLink'
import { dayFacts, dayPhrase, missedToDo, moveOf, nextWorkout, previewTitle, sameWeek } from './model'
import { PlanDetails } from './PlanDetails'
import { useActivities } from './useActivities'
import { useDayRecord } from './useDayRecord'
import { WhatGotInTheWay } from './WhatGotInTheWay'

export type CardProps = {
  day: DashboardDay
  today: string
  /** The week of the day. */
  week: DashboardDay[]
  draft: WorkoutDraft | null
  mobile: boolean
  /** Says whether something typed here is not saved yet. */
  onDirty: (dirty: boolean) => void
  ask: (close: () => void) => void
}

/** What the card itself adds to every kind of day. */
type Shared = { activities: Pick<ReturnType<typeof useActivities>, 'menu' | 'list'> }

const weekdayName = (date: string) => dateLabel(date, { weekday: 'long' })
/** A rest day's figure. Nobody plans it, so it is never mistaken for an exercise. */
const restFigure = 'Heel-to-Toe Walk'

/** The two weeks after a day, without what is already over. Long enough for a workout done every other week. */
function useComing(date: string, today: string) {
  const from = date < today ? today : shiftDate(date, 1)
  return useQuery(queries.days({ from, to: shiftDate(from, 13) })).data ?? []
}

/** The plan of a type, or null for a rest day. */
function usePlan(date: string, type: string | null | undefined, enabled = true) {
  const plan = useQuery({ ...queries.plan(date, type ?? undefined), enabled })
  return { ...plan, own: plan.data && !isRest(plan.data.workoutType) ? plan.data : null }
}

function OpenPlan({ plan, mobile }: { plan: TrainingPlan | null; mobile: boolean }) {
  const [open, setOpen] = useState(false)
  if (!plan) return <TextLink to="/training">Open plan</TextLink>
  return (
    <>
      <button type="button" className="text-link" onClick={() => setOpen(true)}>
        Open plan
      </button>
      <ModalForm
        mobile={mobile}
        open={open}
        onOpenChange={setOpen}
        title={workoutType(plan.workoutType)}
        description={dateLabel(plan.date, { weekday: 'long', month: 'long', day: 'numeric' })}
      >
        <PlanDetails plan={plan} />
        <TextLink to="/training">All training plans</TextLink>
      </ModalForm>
    </>
  )
}

/** What is known while a plan loads, and a retry when it fails. The rest of the card works without it. */
function PlanState({ plan, children }: { plan: ReturnType<typeof usePlan>; children: ReactNode }) {
  if (plan.isError) return <ErrorState error={plan.error} retry={() => void plan.refetch()} />
  if (plan.isPending) return <Loading compact label="Loading workout" />
  return children
}

const planNames = (plan: TrainingPlan | null) => plan?.exercises.map((exercise) => exercise.name) ?? []

function InProgress({ draft, mobile, activities }: { draft: WorkoutDraft; mobile: boolean } & Shared) {
  const [discarding, setDiscarding] = useState(false)
  const { startedAt, exercises, current } = draft
  const total = exercises.reduce((sum, item) => sum + Math.max(targetSets(item), item.sets.length), 0)
  const done = loggedSets(draft)
  const next = exercises[current]
  const url = workoutLogUrl(draft.date)
  const long = startedAt && forgotten(startedAt)
  const resume = (primary: boolean) => (
    <LinkButton primary={primary} to={url}>
      Continue
    </LinkButton>
  )
  const finish = (primary: boolean) => (
    <LinkButton primary={primary} to={`${url}?finish`}>
      Finish
    </LinkButton>
  )
  return (
    <DayCard
      mobile={mobile}
      tone="plan"
      label={
        long ? (
          `Started ${shortTimestamp(startedAt)}. Still going?`
        ) : (
          <>
            In progress
            {startedAt && (
              <>
                {' · '}
                <Elapsed since={startedAt} />
              </>
            )}
          </>
        )
      }
      title={[
        `${workoutType(draft.type || 'Workout')} in progress.`,
        total > done ? `${done} of ${counted(total, 'set')}.` : `${counted(done, 'set')} logged.`,
      ]}
      text={next && `Next: ${next.name}, set ${next.sets.length + 1}`}
      figure={next?.name ?? exercises[0]?.name ?? draft.type}
      main={long ? finish(true) : resume(true)}
      secondary={
        <>
          {long ? resume(false) : finish(false)}
          <Button variant="ghost" onClick={() => setDiscarding(true)}>
            Discard
          </Button>
        </>
      }
      menu={activities.menu}
      footer="Your sets are kept until you finish or discard."
    >
      {exercises.length > 0 && (
        <ExerciseRows
          label="Exercises"
          items={exercises.map((item) => ({
            name: item.name,
            text: `${item.sets.length} of ${counted(Math.max(targetSets(item), item.sets.length), 'set')}`,
          }))}
        />
      )}
      {activities.list}
      <DiscardWorkout draft={draft} open={discarding} close={() => setDiscarding(false)} />
    </DayCard>
  )
}

function Finished({ day, today, mobile, onDirty, ask, activities }: CardProps & Shared) {
  const navigate = useNavigate()
  const [open, setOpen] = useState<'note' | 'time' | null>(null)
  const id = String(day.session?.id)
  const query = useQuery({ ...queries.workout(id), enabled: day.session != null })
  const workout = query.data
  const all = useQuery(queries.workouts()).data
  const url = `/training/workouts/${id}`
  const highest = workout && all && highestTotal(workout, all)
  const minutes = workout?.durationMinutes
  return (
    <DayCard
      mobile={mobile}
      tone="done"
      label="Finished gym day"
      title={[
        `${workoutType(day.session?.workoutType ?? day.workoutType ?? 'Workout')} done.`,
        highest && 'Your highest total so far.',
      ]}
      text={
        workout &&
        (workout.sets > 0
          ? `${formatValue(Math.round(workout.volumeKg))} kg across ${counted(workout.sets, 'set')}${
              workout.newRecords > 0 ? `, with ${counted(workout.newRecords, 'new record')}` : ''
            }.`
          : 'No sets were recorded.')
      }
      figure={workout?.exercises[0]?.exerciseName ?? day.session?.workoutType}
      main={
        day.session && (
          <LinkButton primary to={url}>
            See every set
          </LinkButton>
        )
      }
      secondary={<LinkButton to={workoutLogUrl(day.date)}>Log another</LinkButton>}
      note={
        workout && (
          <Button variant="ghost" className="card-note" onClick={() => setOpen('note')}>
            {workout.notes ? 'Change note' : 'Add a note'}
          </Button>
        )
      }
      menu={[
        ...activities.menu,
        ...(isApp && day.date === today
          ? [
              { label: 'Add photo', onSelect: () => void navigate(`${url}?camera`) },
              { label: 'Share', onSelect: () => void navigate(`${url}?share`) },
            ]
          : []),
      ]}
      footer={workout && (minutes ? `It took ${durationText(minutes)}.` : 'Workout length not recorded.')}
      footerAction={
        workout && (
          <button type="button" className="text-link" onClick={() => setOpen('time')}>
            {minutes ? 'Change time' : 'Add time'}
          </button>
        )
      }
    >
      {query.isError ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : workout ? (
        <>
          <ExerciseRows
            label="What you did"
            items={workout.exercises.map((exercise) => ({
              name: exercise.exerciseName,
              text: setsText(exercise.sets),
            }))}
          />
          {workout.notes && <p className="record-notes">{workout.notes}</p>}
        </>
      ) : (
        day.session && <Loading compact label="Loading workout" />
      )}
      {activities.list}
      <WorkoutValues
        workout={workout}
        open={open}
        close={() => setOpen(null)}
        mobile={mobile}
        onDirty={onDirty}
        ask={ask}
      />
    </DayCard>
  )
}

/** Today's workout, or that of a coming day, which cannot start yet. */
function Planned({ day, today, mobile, activities }: CardProps & Shared) {
  const { date } = day
  const isToday = date === today
  const type = day.workoutType ?? 'Workout'
  const plan = usePlan(date, day.plannedWorkoutType)
  const rest = useDayRecord(day, 'Rest day saved.')
  const missed = useDayRecord(day, 'Marked as missed.')
  const exercises = plan.own?.exercises ?? []
  const { own } = plan
  const moved = day.movedFrom && `Moved from ${weekdayName(day.movedFrom)}.`
  return (
    <DayCard
      mobile={mobile}
      tone="plan"
      label="Planned gym day"
      title={[
        `${workoutType(type)} ${dayPhrase(date, today)}.`,
        exercises.length > 0 && `${counted(exercises.length, 'exercise')} planned.`,
      ]}
      text={[
        moved,
        isToday
          ? 'Start when you’re ready. You can change or skip any exercise.'
          : `You can start it ${dayPhrase(date, today)}.`,
      ]
        .filter(Boolean)
        .join(' ')}
      figure={exercises[0]?.name ?? type}
      main={
        isToday && (
          <LinkButton primary to={startUrl(date, type)}>
            Start workout
          </LinkButton>
        )
      }
      secondary={
        isToday ? (
          <LinkButton to={workoutLogUrl(date, type)}>Change workout</LinkButton>
        ) : (
          <LinkButton to="/training">Change plan</LinkButton>
        )
      }
      note={isToday && <DayNote date={date} today={today} />}
      menu={[
        ...activities.menu,
        ...(isToday
          ? [
              { label: 'Rest today instead', onSelect: () => rest.submit({ type: 'REST', status: 'COMPLETED' }) },
              { label: 'Mark as missed', onSelect: () => missed.submit({ type, status: 'MISSED' }) },
            ]
          : []),
        ...(!isApp && own && exercises.length
          ? [{ label: 'Download guide', onSelect: () => void saveGuide(own) }]
          : []),
      ]}
      footer={own && `Exercises and sets come from your ${workoutType(type)} routine.`}
      footerAction={<OpenPlan plan={own} mobile={mobile} />}
    >
      <PlanState plan={plan}>
        {exercises.length > 0 ? (
          <ExerciseRows
            label="Planned exercises"
            items={exercises.map((item) => ({
              name: item.name,
              text: item.setPrescription ?? (item.sets == null ? '' : counted(item.sets, 'set')),
            }))}
          />
        ) : (
          <p>No exercises are planned.</p>
        )}
      </PlanState>
      {activities.list}
    </DayCard>
  )
}

/** The day's recovery notes. A workout record only for a note would count as a workout. */
function DayNote({ date, today }: { date: string; today: string }) {
  const notes = useQuery(queries.dailyLog(date)).data?.recoveryNotes
  return (
    <Button asChild variant="ghost" className="card-note">
      <CheckInLink date={date} today={today} part="notes">
        {notes ? 'Change note' : 'Add a note'}
      </CheckInLink>
    </Button>
  )
}

/** A missed workout, also after it was moved. One component, so the button keeps the focus when it changes. */
function Missed({ day, week, today, mobile, onDirty, ask, activities }: CardProps & Shared) {
  const cache = useQueryClient()
  const { date, session, movedTo } = day
  const type = day.workoutType ?? 'Workout'
  const name = workoutType(type)
  const isToday = date === today
  const { moveTo, canUndo, full } = moveOf(day, week, today)
  const plan = usePlan(date, type)
  const back = nextWorkout(
    useComing(date, today).filter((item) => item.date > date),
    type,
  )
  const [noting, setNoting] = useState(false)
  const rest = useDayRecord(day, 'Rest day saved.')
  const noted = useDayRecord(day, 'Note saved.', () => setNoting(false))
  const move = useSave({
    save: async ({ from, to }: { from: string; to: string | null }) => {
      await (to ? api.moveWorkout(from, to) : api.undoMove(from))
    },
    onCommitted: () => invalidateMoves(cache),
  })
  const missed = !movedTo
  return (
    <DayCard
      mobile={mobile}
      tone={missed ? 'missed' : 'plan'}
      label={missed ? 'Missed gym day' : 'Moved gym day'}
      title={
        missed
          ? [`${name} missed.`, back && `It’s back ${dayPhrase(back.date, today)}.`]
          : [`${name} moved.`, `It’s on ${weekdayName(movedTo)} now.`]
      }
      text={
        missed
          ? moveTo
            ? `${weekdayName(moveTo)} is free, so you can move it there.`
            : full
              ? 'There’s no free day left this week.'
              : 'If you did it, you can still log it.'
          : canUndo
            ? 'You can undo this until the workout is done.'
            : 'If you did it on this day, you can still log it.'
      }
      figure={planNames(plan.own)[0] ?? type}
      main={
        <LinkButton primary to={isToday ? startUrl(today, type) : workoutLogUrl(date, type)}>
          {isToday ? 'Do it after all' : 'I did this'}
        </LinkButton>
      }
      secondary={
        <>
          {/* One button for both, and never disabled, so it keeps the focus while the day changes. */}
          {(moveTo || canUndo) && (
            <Button aria-disabled={move.isPending} onClick={() => move.submit({ from: date, to: moveTo })}>
              {moveTo ? `Move to ${dateLabel(moveTo, { weekday: 'short' })}` : 'Undo'}
            </Button>
          )}
          {missed && !isToday && <LinkButton to={startUrl(today, type)}>Do it today</LinkButton>}
        </>
      }
      note={
        missed && (
          <Button variant="ghost" className="card-note" onClick={() => setNoting(true)}>
            {session?.notes ? 'Change note' : 'Add a note'}
          </Button>
        )
      }
      menu={[
        ...activities.menu,
        ...(missed
          ? [{ label: 'It was a rest day', onSelect: () => rest.submit({ type: 'REST', status: 'COMPLETED' }) }]
          : []),
      ]}
      footer={
        back && `${name} is planned for ${dateLabel(back.date, { weekday: 'long', month: 'long', day: 'numeric' })}.`
      }
      footerAction={<OpenPlan plan={plan.own} mobile={mobile} />}
    >
      {activities.list}
      {missed && <WhatGotInTheWay key={date} date={date} saved={day.missedReason ?? null} />}
      {session?.notes && <p className="record-notes">{session.notes}</p>}
      <PlanState plan={plan}>
        {plan.own && plan.own.exercises.length > 0 && (
          <ExercisePreview title={`What was planned: ${name}`} names={planNames(plan.own)} />
        )}
      </PlanState>
      <ValueDialog
        mobile={mobile}
        open={noting}
        close={() => setNoting(false)}
        ask={ask}
        title="Why was it missed?"
        description="Saved with this day’s workout."
        label="Note"
        saved={session?.notes ?? ''}
        save={noted}
        submit={(notes) => noted.submit({ type, status: 'MISSED', notes: notes || null })}
        onDirty={onDirty}
      />
    </DayCard>
  )
}

/** What the saved analysis of this week calls good. Its summary and advice are in Up next. */
function GoingWell({ date }: { date: string }) {
  const result = useQuery(queries.analysis()).data
  if (!result?.strengths.length || !sameWeek(date, result.generatedAt)) return null
  return (
    <div className="going-well">
      <h3>
        Going well <AiBadge />
      </h3>
      <ul>
        {result.strengths.map((item, index) => (
          <li key={index}>
            <AnalysisMarkdown>{item}</AnalysisMarkdown>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** A rest day, and a day without a plan. */
function Rest({ day, today, week, mobile, activities }: CardProps & Shared) {
  const { date, session } = day
  const isToday = date === today
  const planned = day.status === 'REST'
  const walk = planned && isActiveRecovery(day.workoutType)
  const walkPlan = useQuery({ ...queries.plan(date), enabled: walk }).data
  const kind = walk ? 'Active recovery' : 'Rest day'
  const log = useQuery({ ...queries.dailyLog(date), enabled: date <= today })
  const coming = useComing(date, today)
  // For a day that is over, the next workout is no longer news.
  const next = date >= today ? nextWorkout(coming) : undefined
  const plan = usePlan(next?.date ?? date, next?.workoutType, next != null)
  const missedAny = isToday && week.some((item) => item.status === 'MISSED')
  const range = { from: week[0]?.date ?? today, to: today }
  const workouts = useQuery({ ...queries.workouts(range), enabled: missedAny }).data
  const missed = missedAny && workouts ? missedToDo(week, workouts) : undefined
  const noTimes = date <= today && log.data !== undefined && !(log.data?.sleepStart && log.data.wakeTime)
  const addTimes = planned && noTimes
  const train = isToday ? (planned ? 'Do a workout anyway' : 'Start a workout') : 'Log a workout'
  const names = planNames(plan.own)
  const active = new Intl.ListFormat('en').format(day.activities.map((activity) => activity.name))
  return (
    <DayCard
      mobile={mobile}
      tone="plan"
      label={planned ? kind : 'No plan'}
      title={[
        active
          ? `${planned ? kind : 'A day'} with ${active}.`
          : walk
            ? date < today
              ? 'Active recovery.'
              : `Active recovery ${dayPhrase(date, today)}.`
            : planned
              ? isToday
                ? 'Rest today.'
                : date > today
                  ? `Rest ${dayPhrase(date, today)}.`
                  : 'Rest day.'
              : 'No workout planned.',
        next && `${workoutType(next.workoutType!)} is ${dayPhrase(next.date, today)}.`,
      ]}
      text={
        dayFacts(log.data, isToday) ||
        (walk && walkPlan?.subtitle
          ? `${walkPlan.subtitle}.`
          : planned
            ? 'No workout is planned for this day.'
            : 'This day has no workout or rest day in your plan.')
      }
      figure={restFigure}
      main={
        addTimes ? (
          <Button asChild variant="primary" className="hero-action">
            <CheckInLink date={date} today={today} part="sleep">
              Add sleep times
            </CheckInLink>
          </Button>
        ) : (
          date <= today && (
            <LinkButton primary to={workoutLogUrl(date)}>
              {train}
            </LinkButton>
          )
        )
      }
      secondary={
        <>
          {addTimes && <LinkButton to={workoutLogUrl(date)}>{train}</LinkButton>}
          {missed?.workoutType && (
            <LinkButton to={startUrl(today, missed.workoutType)}>
              {`Do ${workoutType(missed.workoutType)} today (missed ${weekdayName(missed.date)})`}
            </LinkButton>
          )}
        </>
      }
      note={date <= today && <DayNote date={date} today={today} />}
      menu={activities.menu}
      footer={planned && 'Rest days never count against your week.'}
      footerAction={
        planned ? <OpenPlan plan={plan.own} mobile={mobile} /> : <TextLink to="/training">Plan my week</TextLink>
      }
    >
      {activities.list}
      <GoingWell date={date} />
      {session?.notes && <p className="record-notes">{session.notes}</p>}
      {log.data?.recoveryNotes && <p className="record-notes">{log.data.recoveryNotes}</p>}
      {next && (
        <PlanState plan={plan}>
          {names.length > 0 && <ExercisePreview title={previewTitle(next.date, today)} names={names} />}
        </PlanState>
      )}
    </DayCard>
  )
}

function State(props: CardProps & Shared) {
  const { day, draft, mobile, activities } = props
  if (draft?.date === day.date) return <InProgress draft={draft} mobile={mobile} activities={activities} />
  if (day.status === 'DONE') return <Finished {...props} />
  if (day.status === 'MISSED' || (day.status === 'MOVED' && day.movedTo)) return <Missed {...props} />
  if (day.status === 'PLANNED' || day.status === 'TODAY') return <Planned {...props} />
  return <Rest {...props} />
}

export function WorkoutCard(props: CardProps) {
  const activities = useActivities(props)
  return (
    <>
      <State {...props} activities={activities} />
      {activities.dialog}
    </>
  )
}
