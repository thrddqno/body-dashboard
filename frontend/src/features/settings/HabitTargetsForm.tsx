import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { api } from '../../api/client'
import { weekdays, type HabitTargets, type HabitTargetsInput } from '../../api/contracts'
import { queryKeys } from '../../api/queries'
import { Button, Field, Input } from '../../components/ui'
import { useSave } from '../../hooks/useSave'
import { recordDate, workoutType } from '../../utils/format'
import { targetsOn } from '../../utils/sleep'
import { fieldErrors, numberError, numberFrom } from '../../utils/validation'

type Values = { steps: string; sleep: { bedtime: string; wakeTime: string }[] }

const initial = (targets?: HabitTargets): Values => ({
  steps: String(targets?.dailySteps ?? ''),
  sleep: weekdays.map((day) => ({
    bedtime: targets?.sleep[day]?.bedtime.slice(0, 5) ?? '',
    wakeTime: targets?.sleep[day]?.wakeTime.slice(0, 5) ?? '',
  })),
})

/** One full set of targets and the day it starts. Days before that keep theirs. */
export function HabitTargetsForm({
  targets,
  today,
  close,
}: {
  targets: HabitTargets[]
  today: string
  close: () => void
}) {
  const cache = useQueryClient()
  const form = useRef<HTMLFormElement>(null)
  const [startsOn, setStartsOn] = useState(today)
  // Until something is typed, the form shows what applies on the chosen day.
  const [edited, setEdited] = useState<Values | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const values = edited ?? initial(targetsOn(targets, startsOn))
  const save = useSave({
    save: (body: HabitTargetsInput) => api.saveHabitTargets(startsOn, body),
    success: 'Targets saved.',
    onSaved: () => {
      void cache.invalidateQueries({ queryKey: queryKeys.habitTargets })
      void cache.invalidateQueries({ queryKey: queryKeys.habits })
      close()
    },
  })

  const setSleep = (index: number, name: 'bedtime' | 'wakeTime', value: string) =>
    setEdited({ ...values, sleep: values.sleep.map((day, at) => (at === index ? { ...day, [name]: value } : day)) })

  function submit(event: FormEvent) {
    event.preventDefault()
    const problems = fieldErrors({
      startsOn: startsOn ? undefined : 'Choose a date.',
      steps: numberError(values.steps, { min: 1, max: 200_000 }),
      ...Object.fromEntries(
        weekdays.map((day, index) => {
          const { bedtime, wakeTime } = values.sleep[index]!
          return [
            day,
            // A half-typed time reads as empty.
            form.current?.querySelector(`[data-day=${day}]:invalid`) || !bedtime !== !wakeTime
              ? 'Enter both times, or leave both empty.'
              : bedtime && bedtime === wakeTime
                ? 'Enter different times.'
                : undefined,
          ]
        }),
      ),
    })
    setErrors(problems)
    if (Object.keys(problems).length) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    save.submit({
      dailySteps: numberFrom(values.steps),
      sleep: Object.fromEntries(
        weekdays.flatMap((day, index) => (values.sleep[index]!.bedtime ? [[day, values.sleep[index]!]] : [])),
      ),
    })
  }

  return (
    <form ref={form} noValidate onSubmit={submit} aria-busy={save.isPending}>
      <fieldset className="check-in-form" disabled={save.isPending} aria-label="Sleep and step targets">
        <div className="check-in-fields">
          <Field
            label="Start date"
            error={errors.startsOn}
            hint={
              targets.some((item) => item.startsOn === startsOn) ? 'Replaces the targets from this date' : undefined
            }
          >
            {(props) => (
              <Input {...props} type="date" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} />
            )}
          </Field>
          <Field label="Daily steps" error={errors.steps}>
            {(props) => (
              <Input
                {...props}
                inputMode="numeric"
                autoComplete="off"
                value={values.steps}
                onChange={(event) => setEdited({ ...values, steps: event.target.value })}
              />
            )}
          </Field>
        </div>
        {weekdays.map((day, index) => (
          <div key={day} role="group" aria-label={workoutType(day)}>
            <div className="check-in-fields">
              {(['bedtime', 'wakeTime'] as const).map((name) => (
                <Field
                  key={name}
                  label={`${workoutType(day)} ${name === 'bedtime' ? 'bedtime' : 'wake time'}`}
                  error={name === 'bedtime' ? errors[day] : undefined}
                >
                  {(props) => (
                    <Input
                      {...props}
                      type="time"
                      data-day={day}
                      value={values.sleep[index]![name]}
                      onChange={(event) => setSleep(index, name, event.target.value)}
                    />
                  )}
                </Field>
              ))}
            </div>
            {index === 0 && (
              <Button
                variant="ghost"
                disabled={!values.sleep[0]!.bedtime || !values.sleep[0]!.wakeTime}
                onClick={() => setEdited({ ...values, sleep: weekdays.map(() => values.sleep[0]!) })}
              >
                Use Monday’s times every day
              </Button>
            )}
          </div>
        ))}
        <p className="muted small">
          Each day is the day you wake up. Monday’s bedtime is usually on Sunday evening.
          {startsOn && ` Days before ${recordDate(startsOn)} do not change.`}
        </p>
        <Button type="submit" variant="primary" className="hero-action">
          {save.isPending ? 'Saving…' : 'Save targets'}
        </Button>
      </fieldset>
    </form>
  )
}
