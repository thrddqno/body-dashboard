import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { PlanExercise } from '../../api/contracts'
import { Stepper } from '../../components/Stepper'
import { Button, Choices, Field, Input } from '../../components/ui'
import { ExerciseFigure } from '../exercises/ExerciseFigure'
import { plainReps, repChoices, repRange, toReps } from './prescription'

const choices = [
  ...repChoices.map((value) => ({ value, label: value.replace('-', ' to ') })),
  { value: '', label: 'Other' },
]

/** Sets and reps for one exercise. Every valid change is kept at once, so there is nothing to confirm. */
export function SetsAndReps({
  exercise,
  change,
  move,
  remove,
  next,
  done,
}: {
  exercise: PlanExercise
  change: (exercise: PlanExercise) => void
  /** Undefined at the top or bottom of the list. */
  move: { up?: () => void; down?: () => void }
  remove: () => void
  next?: () => void
  done: () => void
}) {
  const reps = plainReps(exercise.reps)
  const [sets, setSets] = useState(String(exercise.sets ?? ''))
  const [other, setOther] = useState(Boolean(reps) && !repChoices.includes(reps))
  const [[from, to], setRange] = useState(repRange(exercise.reps) ?? ['', ''])
  const [adding, setAdding] = useState({ rest: exercise.rest != null, notes: exercise.notes != null })
  const setsError = sets && !/^([1-9]|1\d|20)$/.test(sets) ? 'Use 1 to 20 sets.' : undefined
  const typed = from || to ? toReps(from, to) : {}
  // Text such as "10 per side" stays until numbers replace it.
  const kept = other && !from && !to ? exercise.reps : null

  const range = (values: [string, string]) => {
    setRange(values)
    const { reps: valid } = toReps(...values)
    if (valid) change({ ...exercise, reps: valid })
  }
  return (
    <div className="sets-and-reps">
      <ExerciseFigure name={exercise.name} />
      <div className="steppers">
        <Stepper
          label="sets"
          unit={sets === '1' ? 'set' : 'sets'}
          value={sets}
          step={1}
          min={1}
          error={setsError}
          onChange={(value) => {
            setSets(value)
            if (/^([1-9]|1\d|20)$/.test(value)) change({ ...exercise, sets: Number(value), setPrescription: null })
          }}
        />
      </div>
      {exercise.setPrescription && <p className="muted small">Now {exercise.setPrescription}</p>}
      <h3>Reps</h3>
      <Choices
        label="Reps"
        value={other ? '' : reps || null}
        options={choices}
        onChange={(value) => {
          setOther(!value)
          if (value) change({ ...exercise, reps: value })
          else setRange(repRange(exercise.reps) ?? ['', ''])
        }}
      />
      {other && (
        <div className="rep-range">
          <Field label="From" error={typed.error} hint={kept ? `Now ${kept}` : undefined}>
            {(props) => (
              <Input
                {...props}
                inputMode="numeric"
                value={from}
                onChange={(event) => range([event.target.value, to])}
              />
            )}
          </Field>
          <Field label="To">
            {(props) => (
              <Input
                {...props}
                inputMode="numeric"
                value={to}
                onChange={(event) => range([from, event.target.value])}
              />
            )}
          </Field>
        </div>
      )}
      {(['rest', 'notes'] as const).map(
        (field) =>
          adding[field] && (
            <Field key={field} label={field === 'rest' ? 'Rest between sets' : 'Note'}>
              {(props) => (
                <Input
                  {...props}
                  autoComplete="off"
                  placeholder={field === 'rest' ? '2 min' : undefined}
                  maxLength={field === 'rest' ? 100 : 1000}
                  value={exercise[field] ?? ''}
                  onChange={(event) => change({ ...exercise, [field]: event.target.value || null })}
                />
              )}
            </Field>
          ),
      )}
      <div className="quiet-actions">
        {!adding.rest && <Button onClick={() => setAdding({ ...adding, rest: true })}>Add rest</Button>}
        {!adding.notes && <Button onClick={() => setAdding({ ...adding, notes: true })}>Add note</Button>}
        <Button disabled={!move.up} onClick={move.up}>
          <ArrowUp size={18} aria-hidden="true" />
          Move up
        </Button>
        <Button disabled={!move.down} onClick={move.down}>
          <ArrowDown size={18} aria-hidden="true" />
          Move down
        </Button>
        <Button onClick={remove}>
          <Trash2 size={18} aria-hidden="true" />
          Remove
        </Button>
      </div>
      <div className="form-footer">
        {next && <Button onClick={done}>Done</Button>}
        <Button variant="primary" onClick={next ?? done}>
          {next ? 'Next exercise' : 'Done'}
        </Button>
      </div>
    </div>
  )
}
