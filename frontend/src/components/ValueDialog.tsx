import { useEffect, useState } from 'react'
import { numberError } from '../utils/validation'
import { ModalForm } from './ModalForm'
import { ErrorState } from './shared'
import { Button, Field, Input } from './ui'

type Save = { isPending: boolean; isError: boolean; error: Error | null; retry: () => void }
type Props = {
  label: string
  saved: string
  /** A whole number of minutes, instead of text. */
  minutes?: boolean
  save: Save
  submit: (value: string) => void
  onDirty: (dirty: boolean) => void
}

function ValueForm({ label, saved, minutes, save, submit, onDirty }: Props) {
  const [value, setValue] = useState(saved)
  const [error, setError] = useState<string>()
  useEffect(() => onDirty(value !== saved), [value, saved, onDirty])
  useEffect(() => () => onDirty(false), [onDirty])
  return (
    <form
      className="form-stack"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const problem = minutes ? numberError(value, { min: 1, max: 1440, decimals: 0, required: true }) : undefined
        setError(problem)
        if (!problem) submit(value.trim())
      }}
    >
      <Field label={label} error={error}>
        {(props) =>
          minutes ? (
            <Input
              {...props}
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              value={value}
              disabled={save.isPending}
              onChange={(event) => setValue(event.target.value)}
            />
          ) : (
            <textarea
              {...props}
              className="control"
              rows={3}
              maxLength={4000}
              autoFocus
              value={value}
              disabled={save.isPending}
              onChange={(event) => setValue(event.target.value)}
            />
          )
        }
      </Field>
      {save.isError && <ErrorState error={save.error} retry={save.retry} />}
      <div className="form-footer">
        <Button type="submit" variant="primary" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : minutes ? 'Save time' : 'Save note'}
        </Button>
      </div>
    </form>
  )
}

/** One note or one number in a dialog, or in a sheet on a phone. */
export function ValueDialog({
  mobile,
  open,
  close,
  ask,
  title,
  description,
  ...form
}: Props & {
  mobile: boolean
  open: boolean
  close: () => void
  /** Asks before something typed is lost. */
  ask: (close: () => void) => void
  title: string
  description: string
}) {
  return (
    <ModalForm
      mobile={mobile}
      open={open}
      onOpenChange={(next) => !next && !form.save.isPending && ask(close)}
      title={title}
      description={description}
    >
      <ValueForm {...form} />
    </ModalForm>
  )
}
