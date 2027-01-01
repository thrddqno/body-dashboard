import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { LateReason, MissedReason, PlanExercise, Routine, WorkoutInput } from '../../api/contracts'
import { queries } from '../../api/queries'
import { Button } from '../../components/ui'
import { missedReasonText } from '../../features/today/missedReasons'
import { planText } from '../../features/routines/prescription'
import { formatValue, minutesToHours, recordDate, workoutType } from '../../utils/format'
import { clockOf, clockText, lateReasonText } from '../../utils/sleep'
import { phoneStore } from '../app'
import { isDeletion, type Attention, type Fields } from '../store'

const fieldLabels: Record<string, string> = {
  name: 'Name',
  archived: 'Deleted',
  date: 'Date',
  workoutType: 'Workout',
  status: 'Status',
  notes: 'Notes',
  exercises: 'Exercises and sets',
  durationMinutes: 'Duration',
  sleepMinutes: 'Sleep',
  sleepStart: 'Sleep time',
  wakeTime: 'Wake time',
  lateReason: 'Why so late',
  to: 'Moved to',
  reason: 'What got in the way',
  minutes: 'Minutes',
  note: 'Note',
  deleted: 'Deleted',
  steps: 'Steps',
  energy: 'Energy',
  painNotes: 'Pain or soreness',
  recoveryNotes: 'Recovery notes',
  estimatedCalories: 'Calories',
  estimatedProteinGrams: 'Protein',
  weightKg: 'Weight',
  waistCm: 'Waist',
  bodyFatPercentage: 'Body fat',
}
const units: Record<string, string> = {
  durationMinutes: 'min',
  estimatedCalories: 'kcal',
  estimatedProteinGrams: 'g',
  weightKg: 'kg',
  waistCm: 'cm',
  bodyFatPercentage: '%',
}

function fieldText({ op }: Attention, field: string, value: unknown, routines: Routine[]): string {
  if (op.type === 'SAVE_SCHEDULE') {
    const routine = routines.find((item) => item.id === value)
    return routine ? workoutType(routine.name) : value ? 'Deleted routine' : 'Rest'
  }
  if (op.type === 'SAVE_ROUTINE' && value != null) {
    if (field === 'archived') return value ? 'Yes' : 'No'
    if (field === 'exercises')
      return (value as PlanExercise[]).map((item) => `${item.name}: ${planText(item)}`).join('; ') || 'None'
  }
  if (op.type === 'SAVE_MOVE') return value ? recordDate(value as string) : 'Not moved'
  if (value == null) return 'Not recorded'
  if (field === 'exercises') {
    const exercises = value as WorkoutInput['exercises']
    if (!exercises.length) return 'None'
    return exercises
      .map(
        ({ exerciseName, sets }) =>
          `${exerciseName}: ${sets.map((set) => `${formatValue(set.weightKg)} × ${set.reps}`).join(', ') || 'no sets'}`,
      )
      .join('; ')
  }
  if (field === 'sleepMinutes') return `${minutesToHours(Number(value), 2)} h`
  if (field === 'sleepStart' || field === 'wakeTime') return clockText(clockOf(value as string))
  if (field === 'reason') return missedReasonText[value as MissedReason]
  if (field === 'lateReason') return lateReasonText(value as LateReason)
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'number') return formatValue(value, units[field])
  if (field === 'date') return recordDate(value as string)
  return ['workoutType', 'status', 'energy'].includes(field) ? workoutType(value as string) : (value as string)
}

function attentionTitle({ op }: Attention) {
  if (op.type === 'SAVE_SCHEDULE') return 'Your week'
  if (op.type === 'SAVE_MOVE') return `Gym day, ${recordDate(op.date!)}`
  if (op.type === 'SAVE_MISSED_REASON') return `Missed workout, ${recordDate(op.date!)}`
  if (op.type === 'SAVE_ACTIVITY') return `${op.body.name as string}, ${recordDate(op.body.date as string)}`
  if (op.type === 'SAVE_ROUTINE') return `${workoutType(op.body.name as string)} routine`
  if (op.type === 'SAVE_WORKOUT')
    return `${workoutType(op.body.workoutType as string)}, ${recordDate(op.body.date as string)}`
  if (op.type === 'DELETE_WORKOUT')
    return `${workoutType(op.base?.workoutType as string)}, ${recordDate(op.base?.date as string)}`
  if (op.type === 'DELETE_BODY_METRIC') return `Measurement, ${recordDate(op.date!)}`
  return op.type === 'SAVE_DAILY_LOG'
    ? `Daily log, ${recordDate(op.date!)}`
    : `Measurement, ${recordDate(op.body.date as string)}`
}

function explain({ op, status, message }: Attention) {
  if (isDeletion(op) && status === 'SUPERSEDED')
    return 'You deleted this on your phone, but it was changed on the server since. It is kept until you decide.'
  if (status === 'DELETED')
    return 'This was deleted on the server, but you also changed it on your phone. It stays deleted until you decide.'
  if (status === 'REJECTED') return `The server refused this change: ${message}`
  return 'This was also changed on the server, and that edit was newer.'
}

/** The words for dropping the phone's change and for using it. */
function choices({ op, status }: Attention): [string, string?] {
  // The same move would be refused again. The day shows what is possible now.
  if (op.type === 'SAVE_MOVE') return ['OK']
  if (isDeletion(op)) return ['Keep it', 'Delete it anyway']
  return status === 'DELETED' ? ['Keep it deleted', 'Restore with my edit'] : ['Discard', 'Use mine']
}

/** A change the server did not take, with both versions to choose from. */
export function AttentionItem({ item }: { item: Attention & { current: Fields | null } }) {
  const cache = useQueryClient()
  const routines = useQuery(queries.routines()).data ?? []
  const resolve = useMutation({
    mutationFn: async (useMine: boolean) => (await phoneStore()).resolve(item, useMine),
    onSuccess: () => cache.invalidateQueries(),
  })
  const [drop, use] = choices(item)
  return (
    <section className="attention-item">
      <h3>{attentionTitle(item)}</h3>
      <p className="muted">{explain(item)}</p>
      <dl className="stat-rows">
        {item.fields.map((field) => (
          <div key={field}>
            <dt>{fieldLabels[field] ?? workoutType(field)}</dt>
            <dd>
              <div>
                Phone: {fieldText(item, field, (isDeletion(item.op) ? item.op.base : item.op.body)?.[field], routines)}
              </div>
              <div className="muted">
                Server:{' '}
                {item.status === 'DELETED' && !item.current
                  ? 'Deleted'
                  : fieldText(item, field, item.current?.[field], routines)}
              </div>
            </dd>
          </div>
        ))}
      </dl>
      {resolve.error && (
        <p role="alert" className="field-error">
          {resolve.error.message}
        </p>
      )}
      <div className="form-footer">
        <Button disabled={resolve.isPending} onClick={() => resolve.mutate(false)}>
          {drop}
        </Button>
        {use && (
          <Button variant="primary" disabled={resolve.isPending} onClick={() => resolve.mutate(true)}>
            {use}
          </Button>
        )}
      </div>
    </section>
  )
}
