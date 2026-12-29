import { Minus, Plus } from 'lucide-react'

/** A number with large minus and plus buttons. It can also be typed. */
export function Stepper({
  label,
  unit,
  value,
  step,
  min,
  error,
  onChange,
}: {
  label: string
  unit: string
  value: string
  step: number
  min: number
  error?: string
  onChange: (value: string) => void
}) {
  const move = (by: number) => onChange(String(Math.max(min, Math.round((Number(value || 0) + by) * 100) / 100)))
  return (
    <div className="stepper">
      <button type="button" aria-label={`Less ${label}`} onClick={() => move(-step)}>
        <Minus size={22} aria-hidden="true" />
      </button>
      <label>
        <input
          aria-label={label}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${label}-error` : undefined}
          inputMode={step % 1 ? 'decimal' : 'numeric'}
          value={value}
          placeholder="–"
          style={{ width: `${Math.max(1.5, value.length + 0.5)}ch` }}
          onFocus={(event) => event.target.select()}
          onChange={(event) => onChange(event.target.value)}
        />
        <span className="muted">{unit}</span>
      </label>
      <button type="button" aria-label={`More ${label}`} onClick={() => move(step)}>
        <Plus size={22} aria-hidden="true" />
      </button>
      {error && (
        <p role="alert" className="field-error" id={`${label}-error`}>
          {error}
        </p>
      )}
    </div>
  )
}
