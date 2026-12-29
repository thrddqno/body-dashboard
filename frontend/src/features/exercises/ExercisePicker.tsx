import { useQuery } from '@tanstack/react-query'
import { Check, ChevronLeft, Plus } from 'lucide-react'
import { useDeferredValue, useMemo, useState, useLayoutEffect, useRef } from 'react'
import { queries } from '../../api/queries'
import { Loading } from '../../components/shared'
import { ModalForm } from '../../components/ModalForm'
import { Button, Input } from '../../components/ui'
import { mobileMedia, useMedia } from '../../hooks/useMedia'
import { normalizeExerciseName } from '../../utils/exercises'
import { formatValue, localDate, recordDate, shiftDate } from '../../utils/format'
import { findExerciseGuidance } from '../session-guide/exerciseGuidance'
import { exerciseFor, exercisesQuery } from './catalog'
import { ExerciseFigure } from './ExerciseFigure'
import { MuscleMap } from './MuscleMap'
import { muscleText } from './muscles'
import {
  equipmentGroups,
  equipmentName,
  exerciseItems,
  muscleGroups,
  searchExercises,
  type ExerciseItem,
} from './search'

function Filter(props: {
  label: string
  all: string
  options: string[]
  value: string
  onChange: (value: string) => void
}) {
  return (
    <select
      className="control"
      aria-label={props.label}
      value={props.value}
      onChange={(event) => props.onChange(event.target.value)}
    >
      <option value="">{props.all}</option>
      {props.options.map((option) => (
        <option key={option}>{option}</option>
      ))}
    </select>
  )
}

function Details({ item }: { item: ExerciseItem }) {
  const last = useQuery(queries.lastExercise(item.name, shiftDate(localDate(), 1)))
  const steps = findExerciseGuidance(item.name)?.steps ?? exerciseFor(item.name)?.steps ?? []
  const heat = Object.fromEntries([
    ...item.helpers.map((name) => [name, 0.35]),
    ...item.muscles.map((name) => [name, 1]),
  ]) as Record<string, number>
  return (
    <div className="exercise-details">
      <div className="exercise-pictures">
        <ExerciseFigure name={item.name} moving />
        {item.muscles.length > 0 && <MuscleMap heat={heat} />}
      </div>
      <dl className="stat-rows">
        {item.muscles.length > 0 && (
          <div>
            <dt>Works</dt>
            <dd>{muscleText(item.muscles)}</dd>
          </div>
        )}
        {item.helpers.length > 0 && (
          <div>
            <dt>Also</dt>
            <dd>{muscleText(item.helpers)}</dd>
          </div>
        )}
        {item.equipment !== undefined && (
          <div>
            <dt>Equipment</dt>
            <dd>{equipmentName(item.equipment)}</dd>
          </div>
        )}
        {last.data && (
          <div>
            <dt>Last time, {recordDate(last.data.date)}</dt>
            <dd>{last.data.sets.map((set) => `${formatValue(set.weightKg)} × ${set.reps}`).join(', ')}</dd>
          </div>
        )}
      </dl>
      {steps.length > 0 && (
        <ol className="exercise-steps">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
    </div>
  )
}

function Picker({ taken, onAdd }: { taken: string[]; onAdd: (names: string[]) => void }) {
  const catalog = useQuery(exercisesQuery)
  const routines = useQuery(queries.routines())
  const workouts = useQuery(queries.workouts())
  const [text, setText] = useState('')
  const [muscle, setMuscle] = useState('')
  const [equipment, setEquipment] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [shown, setShown] = useState<ExerciseItem | null>(null)
  const place = useRef(0)
  const query = useDeferredValue(text)
  const ready = catalog.isSuccess && !routines.isPending && !workouts.isPending
  const items = useMemo(
    () => (ready ? exerciseItems(catalog.data, routines.data ?? [], workouts.data ?? []) : []),
    [ready, catalog.data, routines.data, workouts.data],
  )
  const found = useMemo(() => searchExercises(items, query, muscle, equipment), [items, query, muscle, equipment])
  const has = (names: string[], name: string) =>
    names.some((other) => normalizeExerciseName(other) === normalizeExerciseName(name))
  const toggle = (name: string) =>
    setChosen((names) => (has(names, name) ? names.filter((other) => other !== name) : [...names, name]))
  const typed = text.trim()
  const unlisted =
    typed.length > 0 &&
    typed.length <= 255 &&
    !has(
      items.map((item) => item.name),
      typed,
    ) &&
    !has(chosen, typed)

  const sheet = () => document.querySelector('.exercise-picker')
  const show = (item: ExerciseItem) => {
    place.current = sheet()?.scrollTop ?? 0
    setShown(item)
  }
  // Details start at the top, and Back returns to the same place in the list.
  useLayoutEffect(() => {
    sheet()?.scrollTo(0, shown ? 0 : place.current)
  }, [shown])

  if (!ready) return <Loading label="Loading exercises" />
  if (shown) {
    const added = has(chosen, shown.name)
    return (
      <>
        <Button variant="ghost" className="picker-back" onClick={() => setShown(null)}>
          <ChevronLeft size={20} aria-hidden="true" />
          All exercises
        </Button>
        <h3 className="overlay-title">{shown.name}</h3>
        <Details item={shown} />
        <div className="form-footer">
          <Button
            variant={added ? 'secondary' : 'primary'}
            disabled={has(taken, shown.name)}
            onClick={() => {
              toggle(shown.name)
              setShown(null)
            }}
          >
            {has(taken, shown.name) ? 'Already added' : added ? 'Remove' : 'Choose'}
          </Button>
        </div>
      </>
    )
  }
  const row = (item: ExerciseItem) => {
    const picked = has(chosen, item.name)
    const already = has(taken, item.name)
    return (
      <li key={item.name} className="exercise-row">
        <button type="button" className="exercise-picture" aria-label={`About ${item.name}`} onClick={() => show(item)}>
          <ExerciseFigure name={item.name} />
        </button>
        <button
          type="button"
          className="phone-row"
          aria-pressed={picked}
          disabled={already}
          onClick={() => toggle(item.name)}
        >
          <span className="row-text">
            <strong>{item.name}</strong>
            <span className="muted small">
              {already
                ? 'Already added'
                : [
                    item.muscles.length && muscleText(item.muscles),
                    item.equipment !== undefined && equipmentName(item.equipment),
                  ]
                    .filter(Boolean)
                    .join(', ') || 'Not in the exercise list'}
            </span>
          </span>
          <span className="pick-mark" aria-hidden="true">
            {(picked || already) && <Check size={18} />}
          </span>
        </button>
      </li>
    )
  }
  const yours = found.filter((item) => item.yours)
  const others = found.filter((item) => !item.yours)
  return (
    <>
      <div className="picker-search">
        <Input
          type="search"
          aria-label="Search exercises"
          placeholder="Search"
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Filter
          label="Muscle"
          all="All muscles"
          options={Object.keys(muscleGroups)}
          value={muscle}
          onChange={setMuscle}
        />
        <Filter
          label="Equipment"
          all="All equipment"
          options={equipmentGroups}
          value={equipment}
          onChange={setEquipment}
        />
      </div>
      <p className="sr-only" role="status">
        {found.length} {found.length === 1 ? 'exercise' : 'exercises'}
      </p>
      {yours.length > 0 && (
        <section aria-label="Your exercises">
          <h3>Your exercises</h3>
          <ul>{yours.map(row)}</ul>
        </section>
      )}
      {others.length > 0 && (
        <section aria-label="All exercises">
          <h3>All exercises</h3>
          <ul>{others.map(row)}</ul>
        </section>
      )}
      {!found.length && <p className="muted">Nothing matches.</p>}
      {unlisted && (
        <Button
          className="add-typed"
          onClick={() => {
            setChosen([...chosen, typed])
            setText('')
          }}
        >
          <Plus size={18} aria-hidden="true" />
          Use “{typed}”
        </Button>
      )}
      <div className="form-footer">
        <Button variant="primary" disabled={!chosen.length} onClick={() => onAdd(chosen)}>
          {chosen.length > 1
            ? `Add ${chosen.length} exercises`
            : chosen.length
              ? `Add ${chosen[0]}`
              : 'Choose exercises'}
        </Button>
      </div>
    </>
  )
}

/** Picks one or more exercises by name. */
export function ExercisePicker({
  open,
  close,
  taken = [],
  onAdd,
}: {
  open: boolean
  close: () => void
  /** Already there, so they cannot be added twice. */
  taken?: string[]
  onAdd: (names: string[]) => void
}) {
  const mobile = useMedia(mobileMedia)
  return (
    <ModalForm
      mobile={mobile}
      open={open}
      onOpenChange={(next) => !next && close()}
      title="Add exercises"
      className="exercise-picker"
    >
      <Picker
        taken={taken}
        onAdd={(names) => {
          close()
          onAdd(names)
        }}
      />
    </ModalForm>
  )
}
