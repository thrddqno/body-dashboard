import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { PlanExercise, Routine, WorkoutInput } from '../../api/contracts'
import { queries } from '../../api/queries'
import { Button } from '../../components/ui'
import { planText } from '../../features/routines/prescription'
import { formatValue, minutesToHours, recordDate, workoutType } from '../../utils/format'
import { phoneStore } from '../app'
import type { Attention, Fields } from '../store'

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
  if (typeof value === 'number') return formatValue(value, units[field])
  if (field === 'date') return recordDate(value as string)
  return ['workoutType', 'status', 'energy'].includes(field) ? workoutType(value as string) : (value as string)
}

function attentionTitle({ op }: Attention) {
  if (op.type === 'SAVE_SCHEDULE') return 'Your week'
  if (op.type === 'SAVE_ROUTINE') return `${workoutType(op.body.name as string)} routine`
  if (op.type === 'SAVE_WORKOUT')
    return `${workoutType(op.body.workoutType as string)}, ${recordDate(op.body.date as string)}`
  return op.type === 'SAVE_DAILY_LOG'
    ? `Daily log, ${recordDate(op.date!)}`
    : `Measurement, ${recordDate(op.body.date as string)}`
}

/** A change the server did not take, with both versions to choose from. */
export function AttentionItem({ item }: { item: Attention & { current: Fields | null } }) {
  const cache = useQueryClient()
  const routines = useQuery(queries.routines()).data ?? []
  const resolve = useMutation({
    mutationFn: async (useMine: boolean) => (await phoneStore()).resolve(item, useMine),
    onSuccess: () => cache.invalidateQueries(),
  })
  return (
    <section className="attention-item">
      <h3>{attentionTitle(item)}</h3>
      <p className="muted">
        {item.status === 'REJECTED'
          ? `The server refused this change: ${item.message}`
          : 'This was also changed on the server, and that edit was newer.'}
      </p>
      <dl className="stat-rows">
        {item.fields.map((field) => (
          <div key={field}>
            <dt>{fieldLabels[field] ?? workoutType(field)}</dt>
            <dd>
              <div>Phone: {fieldText(item, field, item.op.body[field], routines)}</div>
              <div className="muted">Server: {fieldText(item, field, item.current?.[field], routines)}</div>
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
          Discard
        </Button>
        <Button variant="primary" disabled={resolve.isPending} onClick={() => resolve.mutate(true)}>
          Use mine
        </Button>
      </div>
    </section>
  )
}
