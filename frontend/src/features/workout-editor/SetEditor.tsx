import type { WorkoutId } from '../../api/contracts'
import { Copy, Plus, Trash2 } from 'lucide-react'
import { useDeferredValue, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { KeyboardEvent } from 'react'
import { Badge, Button, Field, Input, Table } from '../../components/ui'
import { formatValue, recordDate } from '../../utils/format'
import { queries } from '../../api/queries'
import { ErrorState } from '../../components/shared'
import { newSet } from './draft'
import type { DraftExercise, DraftSet } from './draft'

const setFields = [
  { key: 'load', label: 'Load (kg)', mode: 'decimal' },
  { key: 'reps', label: 'Reps', mode: 'numeric' },
  { key: 'rir', label: 'RIR', mode: 'numeric' },
] as const

export function SetEditor({
  exercise,
  errors,
  date,
  excludeId,
  update,
  remove,
}: {
  exercise: DraftExercise
  errors: Record<string, string>
  date: string
  excludeId?: WorkoutId
  update: (exercise: DraftExercise) => void
  remove: () => void
}) {
  const body = useRef<HTMLTableSectionElement>(null)
  const plan = exercise.prescription
  const guidance = plan
    ? [
        plan.setPrescription ?? (plan.sets == null ? null : `${plan.sets} sets`),
        plan.reps ? `${plan.reps} reps` : null,
        plan.rir ? `RIR ${plan.rir}` : null,
        plan.rest ? `Rest ${plan.rest}` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : ''
  const lookupName = useDeferredValue(exercise.name.trim())
  const last = useQuery({ ...queries.lastExercise(lookupName, date, excludeId), enabled: lookupName.length > 0 })
  const prior = lookupName ? last.data : null

  function updateSet(key: number, changes: Partial<DraftSet>) {
    update({ ...exercise, sets: exercise.sets.map((set) => (set.key === key ? { ...set, ...changes } : set)) })
  }

  function enterNext(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    const cells = Array.from(body.current?.querySelectorAll<HTMLElement>('[data-set-cell]') ?? [])
    cells[cells.indexOf(event.currentTarget) + (event.shiftKey ? -1 : 1)]?.focus()
  }

  function append(copy = false) {
    const set = newSet(copy ? exercise.sets.at(-1) : undefined)
    update({ ...exercise, sets: [...exercise.sets, set] })
    requestAnimationFrame(() => body.current?.querySelector<HTMLInputElement>(`#set-${set.key}-load`)?.focus())
  }

  return (
    <section className="panel active-exercise" aria-label="Active exercise">
      <div className="exercise-header">
        <Field label="Exercise name" error={errors[`name-${exercise.key}`]}>
          {(props) => (
            <Input
              {...props}
              autoComplete="off"
              value={exercise.name}
              onChange={(event) => update({ ...exercise, name: event.target.value })}
            />
          )}
        </Field>
        <Button className="icon-button" variant="ghost" onClick={remove} aria-label="Remove exercise">
          <Trash2 size={17} />
        </Button>
      </div>
      {guidance && <p className="planned-guidance muted small">Plan · {guidance}</p>}
      {plan?.notes && <p className="planned-guidance muted small">{plan.notes}</p>}
      {last.isError && <ErrorState error={last.error} retry={() => void last.refetch()} />}
      {prior && (
        <div className="previous-sets">
          <span className="muted small">Last session · {recordDate(prior.date)}</span>
          <ul aria-label="Previous session sets">
            {prior.sets.map((set) => (
              <li key={set.id}>
                <Badge>
                  {formatValue(set.weightKg, 'kg')} × {set.reps}
                  {set.rir == null ? '' : ` · ${set.rir} RIR`}
                  {set.warmup ? ' · Warm-up' : ''}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Table label="Set entry" className="set-table">
        <thead>
          <tr>
            <th scope="col">Set</th>
            {setFields.map((field) => (
              <th scope="col" key={field.key}>
                {field.label}
              </th>
            ))}
            <th scope="col">Set type</th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody ref={body}>
          {exercise.sets.map((set, index) => (
            <tr key={set.key}>
              <th scope="row">{index + 1}</th>
              {setFields.map((field) => {
                const id = `set-${set.key}-${field.key}`
                const error = errors[`${field.key}-${set.key}`]
                return (
                  <td key={field.key}>
                    <label className="sr-only" htmlFor={id}>
                      Set {index + 1} {field.label}
                    </label>
                    <Input
                      id={id}
                      data-set-cell
                      inputMode={field.mode}
                      value={set[field.key]}
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? `${id}-error` : undefined}
                      onKeyDown={enterNext}
                      onChange={(event) => updateSet(set.key, { [field.key]: event.target.value })}
                    />
                    {error && (
                      <p className="field-error" id={`${id}-error`}>
                        {error}
                      </p>
                    )}
                  </td>
                )
              })}
              <td>
                <label className="sr-only" htmlFor={`set-${set.key}-type`}>
                  Set {index + 1} type
                </label>
                <select
                  id={`set-${set.key}-type`}
                  data-set-cell
                  className="control set-type"
                  value={set.warmup ? 'warmup' : 'working'}
                  onChange={(event) => updateSet(set.key, { warmup: event.target.value === 'warmup' })}
                >
                  <option value="working">Working</option>
                  <option value="warmup">Warm-up</option>
                </select>
              </td>
              <td>
                <Button
                  variant="ghost"
                  className="icon-button remove-set"
                  aria-label={`Remove set ${index + 1}`}
                  onClick={() => update({ ...exercise, sets: exercise.sets.filter((row) => row.key !== set.key) })}
                >
                  <Trash2 size={15} />
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
      {exercise.sets.length === 0 && <p className="muted small set-empty">No sets entered for this exercise.</p>}
      <div className="set-actions">
        <Button onClick={() => append()}>
          <Plus size={16} />
          Add set
        </Button>
        <Button variant="ghost" onClick={() => append(true)} disabled={!exercise.sets.length}>
          <Copy size={15} />
          Copy previous set
        </Button>
      </div>
    </section>
  )
}
