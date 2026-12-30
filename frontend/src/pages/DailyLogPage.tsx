import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, ClipboardList, Footprints, Utensils } from 'lucide-react'
import type { FormEvent } from 'react'
import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, ApiError } from '../api/client'
import type { DailyLog, DailyLogInput, Energy } from '../api/contracts'
import { energyLevels } from '../api/contracts'
import { invalidateRecordViews, queries } from '../api/queries'
import { ErrorState, Loading, NotFound, PageHeader } from '../components/shared'
import { Badge, Button, Choices, Field, Input, SelectField } from '../components/ui'
import { mobileMedia, useMedia } from '../hooks/useMedia'
import { useSave } from '../hooks/useSave'
import { useUnsavedChanges } from '../hooks/useUnsavedChanges'
import {
  dateLabel,
  fullDate,
  hoursToMinutes,
  isDate,
  localDate,
  minutesToHours,
  shiftDate,
  workoutType,
} from '../utils/format'
import { fieldErrors, integerLimits, numberError, numberFrom } from '../utils/validation'

const energyOptions = [
  { value: 'none', label: 'Not recorded' },
  ...energyLevels.map((value) => ({ value, label: workoutType(value) })),
]

import { sleepMinutes } from '../utils/sleep'

function initialValues(log: DailyLog | null) {
  return {
    sleepHours: log?.sleepMinutes == null ? '' : String(minutesToHours(log.sleepMinutes, 2)),
    steps: String(log?.steps ?? ''),
    energy: log?.energy ?? 'none',
    estimatedCalories: String(log?.estimatedCalories ?? ''),
    estimatedProteinGrams: String(log?.estimatedProteinGrams ?? ''),
    painNotes: log?.painNotes ?? '',
    recoveryNotes: log?.recoveryNotes ?? '',
  }
}

function useDailySave(date: string) {
  const cache = useQueryClient()
  return useSave({
    save: ({ body, base }: { body: DailyLogInput; base: DailyLogInput | null }) => api.saveDailyLog(date, body, base),
    success: 'Daily log saved.',
    onCommitted: (result) => {
      cache.setQueryData(queries.dailyLog(date).queryKey, result)
      invalidateRecordViews(cache, ['daily-logs', 'range'])
    },
  })
}

const sleepModes = [
  { value: 'duration', label: 'Duration' },
  { value: 'times', label: 'Start and end times' },
]

function DailyForm({ log: opened, save }: { log: DailyLog | null; save: ReturnType<typeof useDailySave> }) {
  const mobile = useMedia(mobileMedia)
  const [sleepMode, setSleepMode] = useState('duration')
  const [sleepStart, setSleepStart] = useState('')
  const [sleepEnd, setSleepEnd] = useState('')
  const timedMinutes = sleepMinutes(sleepStart, sleepEnd)
  // What the form started from. Later changes from elsewhere are merged when saving.
  const [log, setLog] = useState(opened)
  const [values, setValues] = useState(() => initialValues(opened))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const form = useRef<HTMLFormElement>(null)
  const pending = save.isPending
  const serverError = (field: keyof DailyLogInput) =>
    save.error instanceof ApiError ? save.error.fieldErrors[`values.${field}`] : undefined

  const start = initialValues(log)
  const changed = (name: keyof typeof values) => values[name] !== start[name]
  const unsaved = useUnsavedChanges(
    (Object.keys(start) as (keyof typeof values)[]).some(changed) || Boolean(sleepStart || sleepEnd),
    'Your changes to this day will be lost.',
  )
  const importedHint = (field: keyof DailyLogInput, name: keyof typeof values) =>
    log?.importedFields?.includes(field) && !changed(name) ? 'From Mi Fitness' : undefined

  function update(name: keyof typeof values, value: string) {
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: '' }))
    if (save.isError) save.clear()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const problems = fieldErrors({
      sleepHours:
        sleepMode === 'times'
          ? timedMinutes == null
            ? 'Enter different start and end times.'
            : undefined
          : numberError(values.sleepHours, { min: 0, max: 24, decimals: 2 }),
      steps: numberError(values.steps, integerLimits),
      estimatedCalories: numberError(values.estimatedCalories, integerLimits),
      estimatedProteinGrams: numberError(values.estimatedProteinGrams, integerLimits),
      painNotes: values.painNotes.length > 4000 ? 'Use 4,000 characters or fewer.' : undefined,
      recoveryNotes: values.recoveryNotes.length > 4000 ? 'Use 4,000 characters or fewer.' : undefined,
    })
    setErrors(problems)
    if (Object.keys(problems).length) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    const hours = numberFrom(values.sleepHours)
    const body: DailyLogInput = {
      sleepMinutes: sleepMode === 'times' ? timedMinutes : hours == null ? null : hoursToMinutes(hours),
      steps: numberFrom(values.steps),
      energy: values.energy === 'none' ? null : (values.energy as Energy),
      estimatedCalories: numberFrom(values.estimatedCalories),
      estimatedProteinGrams: numberFrom(values.estimatedProteinGrams),
      painNotes: changed('painNotes') ? values.painNotes.trim() || null : (log?.painNotes ?? null),
      recoveryNotes: changed('recoveryNotes') ? values.recoveryNotes.trim() || null : (log?.recoveryNotes ?? null),
    }
    save.submit({ body, base: log }, (result) => {
      setLog(result)
      setValues(initialValues(result))
      setSleepMode('duration')
      setSleepStart('')
      setSleepEnd('')
    })
  }

  return (
    <form id="daily-log-form" ref={form} noValidate onSubmit={submit} aria-busy={pending}>
      <p className="muted form-intro max-md:sr-only" id="daily-save-note">
        Only what you change is saved. Empty a field to remove its value.
      </p>
      <div className="daily-grid">
        <fieldset className="panel daily-group" disabled={pending} aria-labelledby="daily-sleep">
          <h2 id="daily-sleep">
            <Footprints size={18} aria-hidden="true" />
            Sleep and activity
          </h2>
          <Field label="Sleep entry">
            {({ 'aria-invalid': invalid, ...props }) =>
              mobile ? (
                <Choices
                  {...props}
                  label="Sleep entry"
                  options={sleepModes}
                  value={sleepMode}
                  onChange={(mode) => mode && setSleepMode(mode)}
                />
              ) : (
                <SelectField
                  {...props}
                  aria-invalid={invalid}
                  options={sleepModes}
                  value={sleepMode}
                  onChange={setSleepMode}
                />
              )
            }
          </Field>
          {sleepMode === 'times' ? (
            <>
              <div className="field-pair">
                <Field label="Sleep start">
                  {(props) => (
                    <Input
                      {...props}
                      type="time"
                      value={sleepStart}
                      onChange={(event) => setSleepStart(event.target.value)}
                    />
                  )}
                </Field>
                <Field label="Sleep end">
                  {(props) => (
                    <Input
                      {...props}
                      type="time"
                      value={sleepEnd}
                      onChange={(event) => setSleepEnd(event.target.value)}
                    />
                  )}
                </Field>
              </div>
              <p className="muted small">This entry uses the wake date. Only duration is saved.</p>
              {timedMinutes != null && (
                <p role="status">
                  {Math.floor(timedMinutes / 60)} h {timedMinutes % 60} min
                </p>
              )}
              {errors.sleepHours && (
                <p role="alert" className="field-error">
                  {errors.sleepHours}
                </p>
              )}
            </>
          ) : (
            <Field
              label="Sleep (hours)"
              error={errors.sleepHours || serverError('sleepMinutes')}
              hint={importedHint('sleepMinutes', 'sleepHours')}
            >
              {(props) => (
                <Input
                  {...props}
                  inputMode="decimal"
                  value={values.sleepHours}
                  onChange={(event) => update('sleepHours', event.target.value)}
                />
              )}
            </Field>
          )}
          <Field label="Steps" error={errors.steps || serverError('steps')} hint={importedHint('steps', 'steps')}>
            {(props) => (
              <Input
                {...props}
                inputMode="numeric"
                value={values.steps}
                onChange={(event) => update('steps', event.target.value)}
              />
            )}
          </Field>
          <Field label="Energy" error={serverError('energy')}>
            {({ 'aria-invalid': invalid, ...props }) =>
              mobile ? (
                <Choices
                  {...props}
                  label="Energy"
                  className="choices-scale"
                  clearable
                  options={energyOptions.slice(1)}
                  value={values.energy === 'none' ? null : values.energy}
                  onChange={(value) => update('energy', value ?? 'none')}
                />
              ) : (
                <SelectField
                  {...props}
                  aria-invalid={invalid}
                  disabled={pending}
                  options={energyOptions}
                  value={values.energy}
                  onChange={(value) => update('energy', value)}
                />
              )
            }
          </Field>
        </fieldset>
        <fieldset className="panel daily-group" disabled={pending} aria-labelledby="daily-nutrition">
          <h2 id="daily-nutrition">
            <Utensils size={18} aria-hidden="true" />
            Nutrition
          </h2>
          <div className="field-pair">
            <Field
              label="Estimated calories (kcal)"
              error={errors.estimatedCalories || serverError('estimatedCalories')}
            >
              {(props) => (
                <Input
                  {...props}
                  inputMode="numeric"
                  value={values.estimatedCalories}
                  onChange={(event) => update('estimatedCalories', event.target.value)}
                />
              )}
            </Field>
            <Field
              label="Estimated protein (g)"
              error={errors.estimatedProteinGrams || serverError('estimatedProteinGrams')}
            >
              {(props) => (
                <Input
                  {...props}
                  inputMode="numeric"
                  value={values.estimatedProteinGrams}
                  onChange={(event) => update('estimatedProteinGrams', event.target.value)}
                />
              )}
            </Field>
          </div>
        </fieldset>
        <fieldset className="panel daily-group" disabled={pending} aria-labelledby="daily-recovery">
          <h2 id="daily-recovery">
            <ClipboardList size={18} aria-hidden="true" />
            Recovery
          </h2>
          <Field label="Pain or soreness" error={errors.painNotes || serverError('painNotes')}>
            {(props) => (
              <textarea
                {...props}
                className="control"
                rows={3}
                value={values.painNotes}
                onChange={(event) => update('painNotes', event.target.value)}
              />
            )}
          </Field>
          <Field label="Recovery notes" error={errors.recoveryNotes || serverError('recoveryNotes')}>
            {(props) => (
              <textarea
                {...props}
                className="control"
                rows={3}
                value={values.recoveryNotes}
                onChange={(event) => update('recoveryNotes', event.target.value)}
              />
            )}
          </Field>
        </fieldset>
      </div>
      {save.isError && <ErrorState error={save.error} retry={save.retry} />}
      {unsaved.question}
    </form>
  )
}

/** Arrows for a day at a time. The date itself opens the phone's calendar. */
function DaySwitcher({ date, status }: { date: string; status: string }) {
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const step = (days: number, label: string, Icon: typeof ChevronLeft) => (
    <Button asChild variant="ghost" className="icon-button">
      <Link replace to={`/daily-log/${shiftDate(date, days)}`} aria-label={label}>
        <Icon size={22} aria-hidden="true" />
      </Link>
    </Button>
  )
  return (
    <div className="day-switcher">
      {step(-1, 'Previous day', ChevronLeft)}
      <label onClick={() => input.current?.showPicker()}>
        <strong>{dateLabel(date, { weekday: 'long', month: 'long', day: 'numeric' })}</strong>
        <span className="muted small">{status}</span>
        <input
          ref={input}
          type="date"
          aria-label="Choose a day"
          value={date}
          onChange={(event) =>
            isDate(event.target.value) && void navigate(`/daily-log/${event.target.value}`, { replace: true })
          }
        />
      </label>
      {step(1, 'Next day', ChevronRight)}
    </div>
  )
}

function Day({ date }: { date: string }) {
  const mobile = useMedia(mobileMedia)
  const log = useQuery(queries.dailyLog(date))
  const save = useDailySave(date)
  return (
    <>
      <PageHeader
        back="/progress/daily"
        context="Daily log"
        title={mobile ? 'Daily log' : fullDate(date)}
        description={
          !mobile && (
            <div className="date-navigation">
              <Button asChild className="icon-button">
                <Link to={`/daily-log/${shiftDate(date, -1)}`} aria-label="Previous day">
                  <ChevronLeft size={18} />
                </Link>
              </Button>
              <Button asChild className="icon-button">
                <Link to={`/daily-log/${shiftDate(date, 1)}`} aria-label="Next day">
                  <ChevronRight size={18} />
                </Link>
              </Button>
              <Button asChild>
                <Link to="/daily-log">Today</Link>
              </Button>
              {log.isSuccess && (
                <Badge tone={log.data ? 'success' : 'neutral'}>{log.data ? 'Entry recorded' : 'No entry'}</Badge>
              )}
            </div>
          )
        }
        action={
          <Button
            form="daily-log-form"
            type="submit"
            variant="primary"
            disabled={!log.isSuccess || save.isPending}
            aria-describedby="daily-save-note"
          >
            {save.isPending ? 'Saving…' : 'Save daily log'}
          </Button>
        }
      />
      {mobile && <DaySwitcher date={date} status={log.isSuccess ? (log.data ? 'Entry recorded' : 'No entry') : '…'} />}
      {log.isPending ? (
        <Loading label="Loading daily log" />
      ) : log.isError ? (
        <ErrorState error={log.error} retry={() => void log.refetch()} />
      ) : (
        <DailyForm log={log.data} save={save} />
      )}
    </>
  )
}

export function DailyLogPage() {
  const { date } = useParams()
  const dashboard = useQuery({ ...queries.dashboard(), enabled: !date })
  if (date && !isDate(date)) return <NotFound title="Date not found" message="Choose a valid daily log date." />
  if (!date && dashboard.isPending)
    return (
      <>
        <PageHeader back="/progress/daily" title="Daily log" />
        <Loading label="Loading date" />
      </>
    )
  const selected = date ?? dashboard.data?.today.date ?? localDate()
  return <Day key={selected} date={selected} />
}
