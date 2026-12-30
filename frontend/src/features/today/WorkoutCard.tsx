import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Camera, Check, ChevronRight, Ellipsis, Share2 } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { isApp } from '../../api/client'
import type { DashboardDay, TrainingPlan } from '../../api/contracts'
import { queries } from '../../api/queries'
import { Confirm } from '../../components/Confirm'
import { ModalForm } from '../../components/ModalForm'
import { ErrorState, Loading, TextLink } from '../../components/shared'
import { Button, Disclosure, Field } from '../../components/ui'
import { dateLabel, durationText, shortTimestamp, workoutType } from '../../utils/format'
import { ExerciseFigure } from '../exercises/ExerciseFigure'
import { saveGuide } from '../session-guide/saveGuide'
import { forgotten, loggedSets, targetSets, type WorkoutDraft } from '../workout-logger/draft'
import { draftQuery, saveDraft } from '../workout-logger/draftStorage'
import { Elapsed } from '../workout-logger/Elapsed'
import { workoutLogUrl } from '../workouts/links'
import { isRest } from '../workouts/rest'
import { dayName, missedToDo, nextWorkout } from './model'
import { PlanDetails } from './PlanDetails'
import { useDayRecord } from './useDayRecord'

const counted = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

export type CardProps = {
  day: DashboardDay
  today: string
  /** This week, up to Sunday. */
  week: DashboardDay[]
  coming: DashboardDay[]
  draft: WorkoutDraft | null
  mobile: boolean
  /** Says whether something typed here is not saved yet. */
  onDirty: (dirty: boolean) => void
  ask: (close: () => void) => void
}

function Card({
  tone,
  label,
  title,
  figure,
  children,
}: {
  tone: string
  label: ReactNode
  title?: string
  figure?: string
  children: ReactNode
}) {
  return (
    <section className={`today-card hero hero-${tone}`} aria-label="Workout">
      {figure && <ExerciseFigure name={figure} />}
      <p className="hero-label">{label}</p>
      {title && <h2>{title}</h2>}
      {children}
    </section>
  )
}

function Menu({ items }: { items: { label: string; onSelect: () => void }[] }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button variant="ghost" className="icon-button" aria-label="More for this workout">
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

const LinkButton = ({ to, primary, children }: { to: string; primary?: boolean; children: ReactNode }) => (
  <Button asChild variant={primary ? 'primary' : 'secondary'} className={primary ? 'hero-action' : ''}>
    <Link to={to}>{children}</Link>
  </Button>
)

function InProgress({ draft }: { draft: WorkoutDraft }) {
  const cache = useQueryClient()
  const [discarding, setDiscarding] = useState(false)
  const { startedAt, exercises, current } = draft
  const total = exercises.reduce((sum, item) => sum + Math.max(targetSets(item), item.sets.length), 0)
  const done = loggedSets(draft)
  const next = exercises[current]
  const url = workoutLogUrl(draft.date)
  const long = startedAt && forgotten(startedAt)
  async function discard() {
    setDiscarding(false)
    try {
      await saveDraft(null)
    } catch {
      toast.error('The workout could not be discarded. Try again.')
      return
    }
    cache.setQueryData(draftQuery.queryKey, null)
    if (isApp) void import('../../local/live').then(({ hideLive }) => hideLive())
  }
  return (
    <Card
      tone="today"
      figure={next?.name}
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
      title={workoutType(draft.type || 'Workout')}
    >
      <p className="muted">
        {total > done ? `${done} of ${counted(total, 'set')}` : `${counted(done, 'set')} logged`}
        {next && (
          <>
            <br />
            <span>{`Next: ${next.name}, set ${next.sets.length + 1}`}</span>
          </>
        )}
      </p>
      <div className="card-actions">
        {long ? (
          <>
            <LinkButton primary to={`${url}?finish`}>
              Finish
            </LinkButton>
            <LinkButton to={url}>Continue</LinkButton>
            <Button variant="ghost" onClick={() => setDiscarding(true)}>
              Discard
            </Button>
          </>
        ) : (
          <>
            <LinkButton primary to={url}>
              Continue
            </LinkButton>
            <LinkButton to={`${url}?finish`}>Finish</LinkButton>
          </>
        )}
      </div>
      <Confirm
        open={discarding}
        title="Discard this workout?"
        text={done ? `Its ${counted(done, 'logged set')} will be lost.` : 'Nothing was logged in it.'}
        action="Discard workout"
        cancel="Keep"
        close={() => setDiscarding(false)}
        go={() => void discard()}
      />
    </Card>
  )
}

function Finished({ day, today }: { day: DashboardDay; today: string }) {
  const id = String(day.session?.id)
  const workout = useQuery({ ...queries.workout(id), enabled: day.session != null }).data
  const sets = workout?.exercises.reduce((sum, item) => sum + item.sets.length, 0)
  const url = `/training/workouts/${id}`
  return (
    <section className="today-card day-line" aria-label="Workout">
      <Link to={url}>
        <Check size={20} className="done-mark" aria-label="Done:" />
        <span>
          {[
            workoutType(day.session?.workoutType ?? 'Workout'),
            sets && counted(sets, 'set'),
            workout?.durationMinutes && durationText(workout.durationMinutes),
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
        <ChevronRight size={20} aria-hidden="true" />
      </Link>
      <div className="card-actions">
        {isApp && day.date === today && (
          <>
            <LinkButton to={`${url}?camera`}>
              <Camera size={18} aria-hidden="true" />
              Add photo
            </LinkButton>
            <LinkButton to={`${url}?share`}>
              <Share2 size={18} aria-hidden="true" />
              Share
            </LinkButton>
          </>
        )}
        <Button asChild variant="ghost">
          <Link to={workoutLogUrl(day.date)}>Log another</Link>
        </Button>
      </div>
    </section>
  )
}

function Planned({ day, plan, mobile }: { day: DashboardDay; plan: TrainingPlan | null; mobile: boolean }) {
  const { date, session } = day
  const type = day.workoutType ?? 'Workout'
  const rest = useDayRecord(day, 'Rest day saved.')
  const missed = useDayRecord(day, 'Marked as missed.')
  const change = workoutLogUrl(date, type)
  const exercises = plan?.exercises ?? []
  return (
    <Card tone="today" label="Today’s workout" title={workoutType(type)} figure={exercises[0]?.name}>
      {exercises[0] && (
        <p className="muted">{`${counted(exercises.length, 'exercise')} · starts with ${exercises[0].name}`}</p>
      )}
      {exercises.length > 0 && plan && (
        <Disclosure label="Exercises and guidance" defaultOpen={!mobile}>
          <PlanDetails plan={plan} />
        </Disclosure>
      )}
      <div className="card-actions">
        {/* The web form always makes a new record, so an existing one is opened and edited instead. */}
        <LinkButton primary to={mobile ? `${change}&start` : session ? `/training/workouts/${session.id}` : change}>
          Start workout
        </LinkButton>
        {mobile && <LinkButton to={change}>Change</LinkButton>}
        <Menu
          items={[
            { label: 'Rest today instead', onSelect: () => rest.submit({ type: 'REST', status: 'COMPLETED' }) },
            { label: 'Mark as missed', onSelect: () => missed.submit({ type, status: 'MISSED' }) },
            ...(!isApp && plan && exercises.length
              ? [{ label: 'Download guide', onSelect: () => void saveGuide(plan) }]
              : []),
          ]}
        />
      </div>
    </Card>
  )
}

function Missed({
  day,
  today,
  plan,
  mobile,
  onDirty,
  ask,
}: Pick<CardProps, 'day' | 'today' | 'mobile' | 'onDirty' | 'ask'> & { plan: TrainingPlan | null }) {
  const { date, session } = day
  const type = day.workoutType ?? 'Workout'
  const saved = session?.notes ?? ''
  const [note, setNote] = useState<string | null>(null)
  const edit = (next: string | null) => {
    setNote(next)
    onDirty(next !== null && next !== saved)
  }
  const rest = useDayRecord(day, 'Rest day saved.')
  const noted = useDayRecord(day, 'Note saved.', () => edit(null))
  const isToday = date === today
  return (
    <Card
      tone="missed"
      label={`Missed · ${isToday ? 'Today' : dateLabel(date, { weekday: 'long' })}`}
      title={workoutType(type)}
    >
      {plan && plan.exercises.length > 0 && <p className="muted">{counted(plan.exercises.length, 'exercise')}</p>}
      {saved && <p className="record-notes">{saved}</p>}
      <div className="card-actions">
        <LinkButton primary to={workoutLogUrl(today, type)}>
          {isToday ? 'Do it after all' : 'Do it today'}
        </LinkButton>
        {!isToday && (
          <LinkButton to={!mobile && session ? `/training/workouts/${session.id}` : workoutLogUrl(date, type)}>
            I did this
          </LinkButton>
        )}
        <Button onClick={() => edit(saved)}>{saved ? 'Change note' : 'Add a note'}</Button>
        <Menu
          items={[{ label: 'It was a rest day', onSelect: () => rest.submit({ type: 'REST', status: 'COMPLETED' }) }]}
        />
      </div>
      <ModalForm
        mobile={mobile}
        open={note !== null}
        onOpenChange={(next) => !next && !noted.isPending && ask(() => edit(null))}
        title="Why was it missed?"
        description="Saved with this day’s workout."
      >
        <form
          className="form-stack"
          onSubmit={(event) => {
            event.preventDefault()
            noted.submit({ type, status: 'MISSED', notes: note?.trim() || null })
          }}
        >
          <Field label="Note">
            {(props) => (
              <textarea
                {...props}
                className="control"
                rows={3}
                maxLength={4000}
                autoFocus
                value={note ?? ''}
                disabled={noted.isPending}
                onChange={(event) => edit(event.target.value)}
              />
            )}
          </Field>
          {noted.isError && <ErrorState error={noted.error} retry={noted.retry} />}
          <div className="form-footer">
            <Button type="submit" variant="primary" disabled={noted.isPending}>
              {noted.isPending ? 'Saving…' : 'Save note'}
            </Button>
          </div>
        </form>
      </ModalForm>
    </Card>
  )
}

function Rest({ day, today, week, coming }: Pick<CardProps, 'day' | 'today' | 'week' | 'coming'>) {
  const isToday = day.date === today
  const next = nextWorkout(coming)
  const missedAny = isToday && week.some((item) => item.status === 'MISSED')
  const range = { from: week[0]?.date ?? today, to: today }
  const workouts = useQuery({ ...queries.workouts(range), enabled: missedAny }).data
  const missed = missedAny && workouts ? missedToDo(week, workouts) : undefined
  return (
    <Card tone="rest" label={isToday ? 'Today' : dateLabel(day.date, { weekday: 'long' })} title="Rest day">
      {isToday && next?.workoutType && (
        <p className="muted">{`Next: ${workoutType(next.workoutType)}, ${dayName(next.date, today)}`}</p>
      )}
      {day.session?.notes && <p className="record-notes">{day.session.notes}</p>}
      <div className="card-actions">
        {missed?.workoutType && (
          <LinkButton to={workoutLogUrl(today, missed.workoutType)}>
            {`Do ${workoutType(missed.workoutType)} today (missed ${dateLabel(missed.date, { weekday: 'long' })})`}
          </LinkButton>
        )}
        <LinkButton to={workoutLogUrl(day.date)}>{isToday ? 'Do a workout anyway' : 'Log a workout'}</LinkButton>
      </div>
    </Card>
  )
}

export function WorkoutCard(props: CardProps) {
  const { day, today, week, coming, draft, mobile } = props
  const plan = useQuery(queries.plan(day.date, day.plannedWorkoutType ?? undefined))
  const isToday = day.date === today
  if (draft?.date === day.date) return <InProgress draft={draft} />
  if (day.status === 'DONE') return <Finished day={day} today={today} />
  if (plan.isPending) return <Loading label="Loading workout" />
  if (plan.isError) return <ErrorState error={plan.error} retry={() => void plan.refetch()} />
  // The plan of another type than the day's, when a record replaced what was scheduled.
  const own = plan.data && !isRest(plan.data.workoutType) ? plan.data : null
  if (day.date > today)
    return (
      <Card
        tone={day.status.toLowerCase()}
        label={
          day.status === 'PLANNED'
            ? `Planned for ${dayName(day.date, today)}`
            : dateLabel(day.date, { weekday: 'long' })
        }
        title={
          day.status === 'REST'
            ? 'Rest day'
            : day.status === 'PLANNED'
              ? workoutType(day.workoutType ?? '')
              : 'No workout planned'
        }
      >
        {own && <PlanDetails plan={own} />}
      </Card>
    )
  if (day.status === 'TODAY') return <Planned day={day} plan={own} mobile={mobile} />
  if (day.status === 'MISSED') return <Missed {...props} plan={own} />
  if (day.status === 'REST') return <Rest day={day} today={today} week={week} coming={coming} />
  return (
    <Card
      tone="no_plan"
      label={isToday ? 'Today' : dateLabel(day.date, { weekday: 'long' })}
      title="No workout planned"
    >
      <div className="card-actions">
        <LinkButton to={workoutLogUrl(day.date)}>{isToday ? 'Start a workout' : 'Log a workout'}</LinkButton>
        <TextLink to="/training">Plan my week</TextLink>
      </div>
    </Card>
  )
}
