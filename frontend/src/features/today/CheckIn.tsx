import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronRight, CircleAlert } from 'lucide-react'
import type { FormEvent, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { api, ApiError } from '../../api/client'
import type { DailyLog, DailyLogInput, Energy, LateReason, Measurement } from '../../api/contracts'
import { energyLevels, lateReasons } from '../../api/contracts'
import { invalidateRecordViews, queries, queryKeys } from '../../api/queries'
import { Confirm } from '../../components/Confirm'
import { deletionWarning, measurementText } from '../../components/deletion'
import { ModalForm } from '../../components/ModalForm'
import { ErrorState, Loading } from '../../components/shared'
import { Button, Choices, Disclosure, Field, Input } from '../../components/ui'
import { dateLabel, formatValue, hoursToMinutes, minutesToHours, shortDate, workoutType } from '../../utils/format'
import { clockOf, lateBedtime, lateReasonText, nightOf, nightText, sleepMinutes } from '../../utils/sleep'
import { fieldErrors, integerLimits, numberError, numberFrom } from '../../utils/validation'
import { CheckInCard } from './CheckInCard'
import { checkedIn, stillMissing } from './model'

/** Weight and the daily log stay two records, saved by one button. */
type Records = { log: DailyLog | null; metric: Measurement | null }
type Failure = { part: 'weight' | 'deletion' | 'log'; error: Error }

const energyOptions = energyLevels.map((value) => ({ value, label: workoutType(value) }))
const lateOptions = lateReasons.map((value) => ({ value, label: lateReasonText(value) }))
const bodyLimits = { min: 0.01, max: 9999.99, decimals: 2 }
const text = (value: number | null | undefined) => String(value ?? '')

const weightValues = (metric: Measurement | null) => ({
  weightKg: text(metric?.weightKg),
  waistCm: text(metric?.waistCm),
  bodyFatPercentage: text(metric?.bodyFatPercentage),
})
const logValues = (log: DailyLog | null) => ({
  sleepHours: log?.sleepMinutes == null ? '' : String(minutesToHours(log.sleepMinutes, 2)),
  sleepStart: clockOf(log?.sleepStart),
  wakeTime: clockOf(log?.wakeTime),
  lateReason: log?.lateReason ?? '',
  steps: text(log?.steps),
  energy: log?.energy ?? '',
  estimatedCalories: text(log?.estimatedCalories),
  estimatedProteinGrams: text(log?.estimatedProteinGrams),
  painNotes: log?.painNotes ?? '',
  recoveryNotes: log?.recoveryNotes ?? '',
})
const initial = ({ log, metric }: Records) => ({ ...weightValues(metric), ...logValues(log) })
type Values = ReturnType<typeof initial>
type Name = keyof Values
const weightNames = ['weightKg', 'waistCm', 'bodyFatPercentage'] as const

const groups = {
  Food: ['estimatedCalories', 'estimatedProteinGrams'],
  Notes: ['painNotes', 'recoveryNotes'],
  'Waist, body fat': ['waistCm', 'bodyFatPercentage'],
} as const satisfies Record<string, readonly Name[]>
type Group = keyof typeof groups
const groupNames = Object.keys(groups) as Group[]

const isStatus = (error: Error, status: number) => error instanceof ApiError && error.status === status
const failureText = ({ part, error }: Failure) =>
  part === 'log'
    ? `Sleep, energy and the rest were not saved. ${error.message}`
    : part === 'deletion'
      ? `Weight was not deleted. ${error.message}`
      : isStatus(error, 409)
        ? 'This day already has a weight, saved somewhere else. Save again to replace it with yours.'
        : isStatus(error, 404)
          ? 'This day’s weight was deleted somewhere else. Save again to add yours.'
          : `Weight was not saved. ${error.message}`

function CheckInForm({
  date,
  records,
  lastWeight,
  primary,
  focus,
  onDirty,
  onSaved,
}: {
  date: string
  records: Records
  lastWeight?: Measurement
  primary: boolean
  /** Changes when the weight should get the focus. */
  focus?: string
  onDirty: (dirty: boolean) => void
  /** Everything was saved. */
  onSaved: () => void
}) {
  const cache = useQueryClient()
  const form = useRef<HTMLFormElement>(null)
  // What the form started from. Later changes from elsewhere are merged when saving.
  const [started, setStarted] = useState(records)
  const [values, setValues] = useState(() => initial(records))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [asking, setAsking] = useState(false)
  const [failures, setFailures] = useState<Failure[]>([])
  const [open, setOpen] = useState(() => groupNames.filter((name) => groups[name].some((field) => values[field])))

  const start = initial(started)
  const changed = (name: Name) => values[name] !== start[name]
  const weightChanged = weightNames.some(changed)
  const logChanged = (Object.keys(start) as Name[]).some(
    (name) => !(weightNames as readonly Name[]).includes(name) && changed(name),
  )
  const dirty = weightChanged || logChanged
  const newTimes = changed('sleepStart') || changed('wakeTime')
  // The server fills it the same way. Done here too, so the phone knows it offline.
  const filledMinutes = newTimes && !values.sleepHours.trim() ? sleepMinutes(values.sleepStart, values.wakeTime) : null

  const targets = useQuery(queries.habitTargets()).data ?? []
  // A saved reason stays in view, so it can be changed or removed.
  const askWhy =
    Boolean(values.lateReason || start.lateReason) ||
    lateBedtime(targets, date, nightOf(date, values.sleepStart, values.wakeTime).sleepStart)

  useEffect(() => onDirty(dirty), [dirty, onDirty])
  useEffect(() => () => onDirty(false), [onDirty])
  useEffect(() => {
    if (!focus) return
    // After the page has moved the focus to its start.
    const frame = requestAnimationFrame(() => form.current?.querySelector('input')?.focus())
    return () => cancelAnimationFrame(frame)
  }, [focus])

  const save = useMutation({
    mutationFn: async (send: {
      weight: (() => Promise<Measurement>) | null
      deletion: (() => Promise<void>) | null
      log: (() => Promise<DailyLog>) | null
    }) => {
      const failed: Failure[] = []
      const attempt = <T,>(part: Failure['part'], run: (() => Promise<T>) | null) =>
        run?.().catch((error: Error) => void failed.push({ part, error }))
      const [saved, deleted, log] = await Promise.all([
        attempt('weight', send.weight),
        attempt('deletion', send.deletion && (() => send.deletion!().then(() => true))),
        attempt('log', send.log),
      ])
      // It was added, changed or deleted elsewhere, so saving again has to start from what is there now.
      const stale = failed.some(({ part, error }) => part !== 'log' && (isStatus(error, 409) || isStatus(error, 404)))
      const other = stale
        ? await api.measurements({ from: date, to: date }).then(
            (found) => found[0] ?? null,
            () => undefined,
          )
        : undefined
      return { metric: deleted ? null : (saved ?? undefined), log, other, failed }
    },
    onSuccess: ({ metric, log, other, failed }) => {
      if (metric !== undefined)
        cache.setQueryData(queries.measurements({ from: date, to: date }).queryKey, metric ? [metric] : [])
      if (log) cache.setQueryData(queries.dailyLog(date).queryKey, log)
      if (metric !== undefined) invalidateRecordViews(cache, queryKeys.measurements)
      if (log) invalidateRecordViews(cache, ['daily-logs', 'range'])
      const saved = {
        metric: [metric, other, started.metric].find((item) => item !== undefined) ?? null,
        log: log ?? started.log,
      }
      setStarted(saved)
      setValues((current) => ({
        ...current,
        ...(metric !== undefined && weightValues(metric)),
        ...(log && logValues(log)),
      }))
      setFailures(failed)
      if (failed.length) return
      toast.success(
        metric === null && !log
          ? 'Weight deleted.'
          : checkedIn(saved.log)
            ? 'Check-in saved.'
            : stillMissing(saved.log, saved.metric != null),
      )
      onSaved()
    },
  })
  const pending = save.isPending

  // An untouched form follows the records, so a sync or the band's reading shows without reopening it.
  if (!dirty && !pending && (records.log !== started.log || records.metric !== started.metric)) {
    setStarted(records)
    setValues(initial(records))
  }

  function update(name: Name, value: string) {
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: '' }))
  }

  // Waist and body fat are saved with a weight, so they go with it.
  const deleting = started.metric && !values.weightKg.trim() ? started.metric : null

  function submit(event?: FormEvent, confirmed = false) {
    event?.preventDefault()
    if (pending || !dirty) return
    // A half-typed time reads as empty, and would clear the saved one.
    const unfinished = (name: Name) =>
      form.current?.querySelector<HTMLInputElement>(`[name=${name}]`)?.validity.badInput
        ? 'Finish this time or clear it.'
        : undefined
    const tooLong = (value: string) => (value.length > 4000 ? 'Use 4,000 characters or fewer.' : undefined)
    const problems = fieldErrors({
      weightKg:
        !weightChanged || deleting ? undefined : numberError(values.weightKg, { ...bodyLimits, required: true }),
      waistCm: numberError(values.waistCm, bodyLimits),
      bodyFatPercentage: numberError(values.bodyFatPercentage, { ...bodyLimits, max: 100 }),
      sleepHours: numberError(values.sleepHours, { min: 0, max: 24, decimals: 2 }),
      sleepStart: unfinished('sleepStart'),
      wakeTime:
        unfinished('wakeTime') ??
        (values.wakeTime && values.wakeTime === values.sleepStart
          ? 'Enter different sleep and wake times.'
          : undefined),
      steps: numberError(values.steps, integerLimits),
      estimatedCalories: numberError(values.estimatedCalories, integerLimits),
      estimatedProteinGrams: numberError(values.estimatedProteinGrams, integerLimits),
      painNotes: tooLong(values.painNotes),
      recoveryNotes: tooLong(values.recoveryNotes),
    })
    setErrors(problems)
    if (Object.keys(problems).length) {
      setOpen((current) => [...current, ...groupNames.filter((name) => groups[name].some((field) => problems[field]))])
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    if (deleting && !confirmed) {
      setAsking(true)
      return
    }
    const { log, metric } = started
    const body = {
      date,
      weightKg: Number(values.weightKg),
      waistCm: numberFrom(values.waistCm),
      bodyFatPercentage: numberFrom(values.bodyFatPercentage),
    }
    const hours = numberFrom(values.sleepHours)
    const note = (name: 'painNotes' | 'recoveryNotes') =>
      changed(name) ? values[name].trim() || null : (log?.[name] ?? null)
    const input: DailyLogInput = {
      sleepMinutes:
        filledMinutes ??
        (changed('sleepHours') ? (hours == null ? null : hoursToMinutes(hours)) : (log?.sleepMinutes ?? null)),
      ...(newTimes
        ? nightOf(date, values.sleepStart, values.wakeTime)
        : { sleepStart: log?.sleepStart ?? null, wakeTime: log?.wakeTime ?? null }),
      lateReason: (values.lateReason || null) as LateReason | null,
      steps: numberFrom(values.steps),
      energy: (values.energy || null) as Energy | null,
      estimatedCalories: numberFrom(values.estimatedCalories),
      estimatedProteinGrams: numberFrom(values.estimatedProteinGrams),
      painNotes: note('painNotes'),
      recoveryNotes: note('recoveryNotes'),
    }
    setFailures([])
    save.mutate({
      deletion: deleting && (() => api.deleteMeasurement(deleting)),
      weight:
        weightChanged && !deleting
          ? () => (metric ? api.correctMeasurement(body, metric) : api.createMeasurement(body))
          : null,
      log: logChanged ? () => api.saveDailyLog(date, input, log) : null,
    })
  }

  const refused = Object.assign(
    {},
    ...failures.map(({ error }) => (error instanceof ApiError ? error.fieldErrors : {})),
  ) as Record<string, string | undefined>
  const field = (
    name: Name,
    label: string,
    server: string,
    options: { hint?: string; whole?: boolean; time?: boolean } = {},
  ) => {
    const imported = started.log?.importedFields?.includes(server) && !changed(name)
    return (
      <Field
        label={label}
        error={errors[name] || refused[`values.${server}`] || refused[server]}
        hint={
          name === 'sleepHours' && filledMinutes != null
            ? `Will be ${formatValue(minutesToHours(filledMinutes, 2), 'h')}, from your times`
            : start[name] && !values[name].trim()
              ? name === 'weightKg'
                ? 'Will be deleted'
                : 'Will be cleared'
              : imported
                ? 'From Mi Fitness'
                : options.hint
        }
      >
        {(props) => (
          <Input
            {...props}
            {...(options.time
              ? { type: 'time', name }
              : { inputMode: options.whole ? ('numeric' as const) : ('decimal' as const) })}
            autoComplete="off"
            value={values[name]}
            onChange={(event) => update(name, event.target.value)}
          />
        )}
      </Field>
    )
  }
  const notes = (name: 'painNotes' | 'recoveryNotes', label: string) => (
    <Field
      label={label}
      error={errors[name] || refused[`values.${name}`]}
      hint={start[name] && !values[name].trim() ? 'Will be cleared' : undefined}
    >
      {(props) => (
        <textarea
          {...props}
          className="control"
          rows={3}
          value={values[name]}
          onChange={(event) => update(name, event.target.value)}
        />
      )}
    </Field>
  )
  const group = (name: Group, children: ReactNode) => (
    <Disclosure
      label={name}
      open={open.includes(name)}
      onOpenChange={(next) => setOpen(next ? [...open, name] : open.filter((item) => item !== name))}
    >
      <div className="check-in-fields">{children}</div>
    </Disclosure>
  )

  return (
    <form ref={form} noValidate onSubmit={submit} aria-busy={pending}>
      <fieldset className="check-in-form" disabled={pending} aria-label="Check-in">
        <div className="check-in-fields">
          {field('weightKg', 'Weight (kg)', 'weightKg', {
            hint: lastWeight && `Last ${formatValue(lastWeight.weightKg, 'kg')}, ${shortDate(lastWeight.date)}`,
          })}
          {field('sleepHours', 'Sleep (hours)', 'sleepMinutes')}
          {field('sleepStart', 'Sleep time', 'sleepStart', { time: true })}
          {field('wakeTime', 'Wake time', 'wakeTime', { time: true })}
          {field('steps', 'Steps', 'steps', { whole: true })}
        </div>
        {askWhy && (
          <Field
            label="Why so late? (optional)"
            error={refused['values.lateReason']}
            hint={start.lateReason && !values.lateReason ? 'Will be cleared' : undefined}
          >
            {({ id, 'aria-describedby': describedBy }) => (
              <Choices
                id={id}
                aria-describedby={describedBy}
                label="Why so late?"
                clearable
                options={lateOptions}
                value={(values.lateReason || null) as LateReason | null}
                onChange={(value) => update('lateReason', value ?? '')}
              />
            )}
          </Field>
        )}
        <Field
          label="Energy"
          error={refused['values.energy']}
          hint={start.energy && !values.energy ? 'Will be cleared' : undefined}
        >
          {({ id, 'aria-describedby': describedBy }) => (
            <>
              <Choices
                id={id}
                aria-describedby={describedBy}
                label="Energy"
                className="choices-scale"
                clearable
                options={energyOptions}
                value={(values.energy || null) as Energy | null}
                onChange={(value) => update('energy', value ?? '')}
              />
              <p className="scale-names" aria-hidden="true">
                <span>Very low</span>
                {values.energy ? <strong>{workoutType(values.energy)}</strong> : <span>Tap a bar</span>}
                <span>Very high</span>
              </p>
            </>
          )}
        </Field>
        <div className="check-in-groups">
          {group(
            'Food',
            <>
              {field('estimatedCalories', 'Calories (kcal)', 'estimatedCalories', { whole: true })}
              {field('estimatedProteinGrams', 'Protein (g)', 'estimatedProteinGrams', { whole: true })}
            </>,
          )}
          {group(
            'Notes',
            <>
              {notes('painNotes', 'Pain or soreness')}
              {notes('recoveryNotes', 'Recovery notes')}
            </>,
          )}
          {group(
            'Waist, body fat',
            <>
              {field('waistCm', 'Waist (cm)', 'waistCm')}
              {field('bodyFatPercentage', 'Body fat (%)', 'bodyFatPercentage')}
            </>,
          )}
        </div>
        {failures.length > 0 && (
          <div className="error-state">
            <div role="alert">
              <CircleAlert size={17} aria-hidden="true" />
              <div>
                {failures.map((failure) => (
                  <p key={failure.part}>{failureText(failure)}</p>
                ))}
              </div>
            </div>
            <Button onClick={() => submit()}>Try again</Button>
          </div>
        )}
        <Button type="submit" variant={primary ? 'primary' : 'secondary'} className="hero-action" disabled={!dirty}>
          {pending ? 'Saving…' : 'Save check-in'}
        </Button>
        {started.metric && (
          <Confirm
            open={asking}
            title="Delete this weight?"
            text={`${measurementText(started.metric)}. ${deletionWarning}`}
            action="Delete weight"
            close={() => setAsking(false)}
            go={() => {
              setAsking(false)
              submit(undefined, true)
            }}
          />
        )}
      </fieldset>
    </form>
  )
}

function Summary({ log, metric }: Records) {
  return [
    metric && formatValue(metric.weightKg, 'kg'),
    (log && nightText(log)) ?? (log?.sleepMinutes != null && formatValue(minutesToHours(log.sleepMinutes), 'h')),
    log?.steps != null && `${formatValue(log.steps)} steps`,
    log?.energy && `Energy ${workoutType(log.energy).toLowerCase()}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** `?check-in` opens it, so widgets, reminders and Ctrl K can, and Android's back button closes the sheet. */
export function CheckIn({
  date,
  today,
  recent,
  primary,
  mobile,
  onDirty,
  unsaved,
}: {
  date: string
  today: string
  /** Newest first. */
  recent: Measurement[]
  primary: boolean
  mobile: boolean
  onDirty: (dirty: boolean) => void
  unsaved: { ask: (go: () => void) => void; release: () => void }
}) {
  const navigate = useNavigate()
  const { key, state } = useLocation() as { key: string; state: { opened?: boolean } | null }
  const [search, setSearch] = useSearchParams()
  const asked = search.has('check-in')
  const [editing, setEditing] = useState(false)
  const log = useQuery(queries.dailyLog(date))
  const metrics = useQuery(queries.measurements({ from: date, to: date }))
  const failed = [log, metrics].find((query) => query.isError)

  if (failed) return <ErrorState error={failed.error} retry={() => void failed.refetch()} />
  if (log.data === undefined || !metrics.data) return <Loading label="Loading check-in" />

  const records: Records = { log: log.data, metric: metrics.data[0] ?? null }
  const done = checkedIn(records.log)
  const started = records.metric != null || records.log != null
  const close = () => {
    setEditing(false)
    if (!asked) return
    unsaved.release()
    if (state?.opened) void navigate(-1)
    else
      setSearch(
        (params) => {
          params.delete('check-in')
          return params
        },
        { replace: true },
      )
  }
  const previous = recent.find((item) => item.date < date)
  const form = (
    <CheckInForm
      date={date}
      records={records}
      lastWeight={previous}
      primary={primary || mobile}
      focus={asked ? key : undefined}
      onDirty={onDirty}
      onSaved={() => {
        // Another save may follow while something is left, so the website keeps the form open.
        if (mobile || asked || editing) close()
      }}
    />
  )
  const openUrl = `/?${date === today ? '' : `date=${date}&`}check-in`
  const line = (
    <section className="today-card day-line" aria-label="Check-in">
      <div>
        <Check size={20} className="done-mark" aria-label="Done:" />
        <span>
          <Summary {...records} />
        </span>
        <Button asChild variant="ghost">
          <Link to={openUrl} state={{ opened: true }} aria-label="Edit check-in">
            Edit
          </Link>
        </Button>
      </div>
    </section>
  )

  if (mobile)
    return (
      <>
        {done ? (
          line
        ) : (
          <section className="phone-list" aria-label="Check-in">
            <Link className="phone-row" to={openUrl} state={{ opened: true }}>
              <span className="row-text">
                <strong>Check in</strong>
                <span className="muted small">
                  {started ? stillMissing(records.log, records.metric != null) : 'Weight, sleep, energy'}
                </span>
              </span>
              <ChevronRight size={20} className="row-end" aria-hidden="true" />
            </Link>
          </section>
        )}
        <ModalForm
          mobile
          open={asked}
          onOpenChange={(next) => !next && unsaved.ask(close)}
          title="Check in"
          description={dateLabel(date, { weekday: 'long', month: 'long', day: 'numeric' })}
        >
          {form}
        </ModalForm>
      </>
    )
  if (records.log && done && !editing && !asked)
    return (
      <CheckInCard
        log={records.log}
        metric={records.metric}
        previous={previous}
        isToday={date === today}
        onEdit={() => setEditing(true)}
      />
    )
  return (
    <section className="today-card panel" aria-label="Check-in">
      <header className="panel-heading">
        <h2>Check-in</h2>
        {done && (
          <Button variant="ghost" onClick={() => unsaved.ask(close)}>
            Close
          </Button>
        )}
      </header>
      {started && !done && <p className="muted small">{stillMissing(records.log, records.metric != null)}</p>}
      {form}
    </section>
  )
}
