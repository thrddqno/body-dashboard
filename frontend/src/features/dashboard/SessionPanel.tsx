import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Dumbbell } from 'lucide-react'
import { Link } from 'react-router-dom'
import { isApp } from '../../api/client'
import type { DashboardDay, TrainingPlan } from '../../api/contracts'
import { Empty, ErrorState, Loading, TextLink } from '../../components/shared'
import { Badge, Button, Disclosure } from '../../components/ui'
import { fullDate, workoutType } from '../../utils/format'
import { workoutLogUrl } from '../workouts/links'
import { isRest } from '../workouts/rest'

import { DownloadGuide } from '../session-guide/DownloadGuide'

import { statusLabels, statusTones } from './status'
export function PlanDetails({ plan }: { plan: TrainingPlan }) {
  const extra = [
    ['Warm-up', plan.warmup],
    ['Guardrails', plan.guardrails],
    ['Optional', plan.optional],
  ] as const
  return (
    <>
      {plan.exercises.length > 0 && (
        <ul className="plan-exercises">
          {plan.exercises.map((exercise, index) => (
            <li key={`${exercise.name}-${index}`}>
              <span>{exercise.name}</span>
              <span className="muted">
                {exercise.setPrescription ??
                  [
                    exercise.sets != null ? `${exercise.sets} sets` : null,
                    exercise.reps ? `${exercise.reps} reps` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      )}
      {(extra.some(([, list]) => list.length > 0) ||
        plan.exercises.some((exercise) => exercise.rir || exercise.rest || exercise.notes)) && (
        <Disclosure label="Session guidance">
          {extra
            .filter(([, list]) => list.length > 0)
            .map(([title, list]) => (
              <div key={title}>
                <h3>{title}</h3>
                <ul className="prose-list">
                  {list.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          {plan.exercises.some((exercise) => exercise.rir || exercise.rest || exercise.notes) && (
            <div>
              <h3>Exercise cues</h3>
              <ul className="prose-list">
                {plan.exercises.map((exercise, index) => {
                  const cues = [
                    exercise.rir && `RIR ${exercise.rir}`,
                    exercise.rest && `Rest ${exercise.rest}`,
                    exercise.notes,
                  ].filter(Boolean)
                  return cues.length ? (
                    <li key={index}>
                      <strong>{exercise.name}</strong> · {cues.join(' · ')}
                    </li>
                  ) : null
                })}
              </ul>
            </div>
          )}
        </Disclosure>
      )}
    </>
  )
}

export function SessionPanel({
  day,
  today,
  plan,
}: {
  day: DashboardDay
  today: string
  plan: ReturnType<typeof useQuery<TrainingPlan | null>>
}) {
  const { date, session, status } = day
  const rest = isRest(plan.data?.workoutType)
  const action = session ? (
    <Button asChild variant="primary">
      <Link to={`/training/workouts/${session.id}`}>
        View workout
        <ArrowRight size={16} />
      </Link>
    </Button>
  ) : (
    plan.data && (
      <Button asChild variant="primary">
        <Link to={workoutLogUrl(date, plan.data.workoutType)}>
          {rest ? 'Log rest day' : date === today ? 'Start workout' : 'Log workout'}
          <ArrowRight size={16} />
        </Link>
      </Button>
    )
  )

  return (
    <section className="panel session-panel">
      <div className="session-top">
        <p className="eyebrow">
          <Dumbbell size={16} aria-hidden="true" />
          {date === today ? "Today's session" : fullDate(date)}
        </p>
        {!plan.isPending && !plan.isError && (
          <Badge tone={statusTones[status]}>
            <span className="status-dot" />
            {statusLabels[status]}
          </Badge>
        )}
      </div>
      {plan.isPending ? (
        <Loading compact label="Loading training plan" />
      ) : plan.isError ? (
        <ErrorState error={plan.error} retry={() => void plan.refetch()} />
      ) : plan.data ? (
        <>
          <h2>{plan.data.title}</h2>
          {plan.data.subtitle && <p className="muted session-subtitle">{plan.data.subtitle}</p>}
          <PlanDetails plan={plan.data} />
        </>
      ) : (
        <>
          <h2>{day.workoutType ? workoutType(day.workoutType) : 'No scheduled session'}</h2>
          <Empty
            message={
              session ? 'The workout record is available in your history.' : 'There is no training plan for this date.'
            }
            action={session ? undefined : <TextLink to={workoutLogUrl(date)}>Log a workout</TextLink>}
          />
        </>
      )}
      {action && (
        <div className="session-action">
          {action}
          {!isApp && status !== 'DONE' && !plan.isError && plan.data && <DownloadGuide plan={plan.data} />}
        </div>
      )}
    </section>
  )
}
