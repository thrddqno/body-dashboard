import { useQuery } from '@tanstack/react-query'
import type { Workout } from '../../api/contracts'
import { queries } from '../../api/queries'
import { Table } from '../../components/ui'
import { formatValue, shortDate, workoutType } from '../../utils/format'
import { ExerciseFigure } from '../exercises/ExerciseFigure'
import { counted, finishedUpTo } from './facts'

type Exercise = Workout['exercises'][number]
const kg = (value: number) => formatValue(Math.round(value))
/** Warm-ups count, as they do in the workout's total. */
const lifted = (sets: Exercise['sets']) => sets.reduce((sum, set) => sum + set.weightKg * set.reps, 0)
const extra = (set: Exercise['sets'][number]) =>
  [set.warmup && 'Warm-up', set.rir != null && `${formatValue(set.rir)} RIR`].filter(Boolean).join(', ')

/** What the workout came to, in large numbers. */
export function WorkoutTotals({ workout }: { workout: Workout }) {
  const { volumeKg, sets, exercises, newRecords } = workout
  const facts = [
    { value: kg(volumeKg), name: 'kg lifted' },
    { value: sets, name: sets === 1 ? 'set' : 'sets' },
    { value: exercises.length, name: exercises.length === 1 ? 'exercise' : 'exercises' },
    { value: newRecords, name: newRecords === 1 ? 'new record' : 'new records' },
  ]
  return (
    <dl className="workout-totals" aria-label="Workout totals">
      {facts.map(({ value, name }) => (
        <div key={name} className={name.startsWith('exercise') ? 'total-exercises' : undefined}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Every set in one table, or a card for each exercise on a phone. */
export function EverySet({ workout, mobile }: { workout: Workout; mobile: boolean }) {
  const { exercises } = workout
  const done = workout.status === 'COMPLETED'
  if (mobile)
    return (
      <>
        {exercises.map((exercise) => (
          <section key={exercise.id} className="panel set-card" aria-label={exercise.exerciseName}>
            <header>
              <ExerciseFigure name={exercise.exerciseName} fallback />
              <h2>{exercise.exerciseName}</h2>
              {done && <span>{`${kg(lifted(exercise.sets))} kg`}</span>}
            </header>
            {exercise.sets.length ? (
              <ol>
                {exercise.sets.map((set) => (
                  <li key={set.id}>
                    <b>{`${formatValue(set.weightKg)} × ${set.reps}`}</b>
                    <span>{extra(set)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">No sets were recorded.</p>
            )}
          </section>
        ))}
        <p className="muted set-note">Each box is weight in kg × reps. RIR is how many more reps you had left.</p>
      </>
    )
  const most = Math.max(1, ...exercises.map((exercise) => exercise.sets.length))
  return (
    <section className="panel every-set">
      <Table label="Every set">
        <thead>
          <tr>
            <th scope="col">Exercise</th>
            {Array.from({ length: most }, (_, index) => (
              <th key={index} scope="col">{`Set ${index + 1}`}</th>
            ))}
            {done && <th scope="col">Total kg</th>}
          </tr>
        </thead>
        <tbody>
          {exercises.map((exercise) => (
            <tr key={exercise.id}>
              <th scope="row">
                <span>
                  <ExerciseFigure name={exercise.exerciseName} fallback />
                  {exercise.exerciseName}
                </span>
              </th>
              {Array.from({ length: most }, (_, index) => {
                const set = exercise.sets[index]
                return (
                  <td key={index}>
                    {set && (
                      <>
                        <b>{`${formatValue(set.weightKg, 'kg')} × ${set.reps}`}</b>
                        <span>{extra(set)}</span>
                      </>
                    )}
                  </td>
                )
              })}
              {done && <td>{kg(lifted(exercise.sets))}</td>}
            </tr>
          ))}
        </tbody>
      </Table>
      <p className="muted set-note">RIR is how many more reps you had left.</p>
    </section>
  )
}

/** The last five finished workouts up to this one. */
export function LastWorkouts({ workout }: { workout: Workout }) {
  const all = useQuery(queries.workouts()).data
  const last = all ? finishedUpTo(workout, all).slice(-5) : []
  // Alone, a bar has nothing to compare it with.
  if (last.length < 2) return null
  const most = Math.max(1, ...last.map((item) => item.volumeKg))
  return (
    <section className="panel last-workouts" aria-label="Kg lifted">
      <h2>{`Kg lifted, last ${counted(last.length, 'workout')}`}</h2>
      <ol>
        {last.map((item) => (
          <li key={item.id} aria-current={item.id === workout.id || undefined}>
            <b>{kg(item.volumeKg)}</b>
            <i aria-hidden="true" style={{ '--part': item.volumeKg / most } as React.CSSProperties} />
            <span>
              <strong>{workoutType(item.workoutType)}</strong>
              {shortDate(item.date)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}
