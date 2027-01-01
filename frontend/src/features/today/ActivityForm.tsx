import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import type { Activity, ActivityInput } from '../../api/contracts'
import { invalidateDays } from '../../api/queries'
import { DeleteRecord } from '../../components/DeleteRecord'
import { ErrorState } from '../../components/shared'
import { Button, Field, Input } from '../../components/ui'
import { useSave } from '../../hooks/useSave'
import { dateLabel, isDate } from '../../utils/format'
import { numberError, numberFrom } from '../../utils/validation'

type FormProps = {
  date: string
  today: string
  /** The one to change, or null for a new one. */
  activity: Activity | null
  close: () => void
  onDirty: (dirty: boolean) => void
}

export function ActivityForm({ date, today, activity, close, onDirty }: FormProps) {
  const cache = useQueryClient()
  const [id] = useState(() => activity?.id ?? crypto.randomUUID())
  const [start] = useState({
    name: activity?.name ?? '',
    date: activity?.date ?? date,
    minutes: String(activity?.minutes ?? ''),
    note: activity?.note ?? '',
  })
  const [values, setValues] = useState(start)
  const [errors, setErrors] = useState<Partial<Record<keyof typeof start, string>>>({})
  const save = useSave({
    save: (body: ActivityInput) => api.saveActivity(id, body),
    success: 'Activity saved.',
    onCommitted: () => invalidateDays(cache),
    onSaved: close,
  })
  const dirty = JSON.stringify(values) !== JSON.stringify(start)
  useEffect(() => onDirty(dirty), [dirty, onDirty])
  useEffect(() => () => onDirty(false), [onDirty])
  const field = (name: keyof typeof start) => ({
    value: values[name],
    disabled: save.isPending,
    onChange: (event: { target: { value: string } }) => setValues({ ...values, [name]: event.target.value }),
  })
  return (
    <form
      className="form-stack"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const problems = {
          name: values.name.trim() ? undefined : 'Enter a name.',
          date: !isDate(values.date)
            ? 'Choose a date.'
            : values.date > today
              ? 'Choose today or an earlier day.'
              : undefined,
          minutes: numberError(values.minutes, { min: 1, max: 1440, decimals: 0 }),
        }
        setErrors(problems)
        if (Object.values(problems).some(Boolean)) return
        save.submit({
          date: values.date,
          name: values.name.trim(),
          minutes: numberFrom(values.minutes),
          note: values.note.trim() || null,
        })
      }}
    >
      <Field label="Activity" error={errors.name}>
        {(props) => (
          <Input {...props} {...field('name')} autoFocus maxLength={100} placeholder="Such as badminton or a hike" />
        )}
      </Field>
      <Field label="Date" error={errors.date}>
        {(props) => <Input {...props} {...field('date')} type="date" max={today} />}
      </Field>
      <Field label="Minutes" hint="Optional" error={errors.minutes}>
        {(props) => <Input {...props} {...field('minutes')} inputMode="numeric" autoComplete="off" />}
      </Field>
      <Field label="Note" hint="Optional">
        {(props) => <textarea {...props} {...field('note')} className="control" rows={2} maxLength={4000} />}
      </Field>
      {save.isError && <ErrorState error={save.error} retry={save.retry} />}
      <div className="form-footer">
        {activity && (
          <DeleteRecord
            record="activity"
            text={`${activity.name}, ${dateLabel(activity.date, { month: 'long', day: 'numeric' })}. This cannot be undone.`}
            remove={() => api.deleteActivity(activity.id)}
            onDeleted={async () => {
              await invalidateDays(cache)
              close()
            }}
            onChanged={() => void invalidateDays(cache)}
          />
        )}
        <Button type="submit" variant="primary" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save activity'}
        </Button>
      </div>
    </form>
  )
}
