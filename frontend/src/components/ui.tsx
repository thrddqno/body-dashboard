import { forwardRef, useId } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import { ChevronDown, ChevronUp, Check } from 'lucide-react'
import { Collapsible, Label, Select, Slot, Tabs, Tooltip } from 'radix-ui'

// Locally styled shadcn/ui composition on Radix primitives.
type ButtonProps = ComponentProps<'button'> & { variant?: 'primary' | 'secondary' | 'ghost'; asChild?: boolean }
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', asChild, className = '', type = 'button', ...props },
  ref,
) {
  const Component = asChild ? Slot.Root : 'button'
  return (
    <Component
      ref={ref}
      type={asChild ? undefined : type}
      className={`button button-${variant} ${className}`}
      {...props}
    />
  )
})

export const Input = forwardRef<HTMLInputElement, ComponentProps<'input'>>(function Input(
  { className = '', ...props },
  ref,
) {
  return <input ref={ref} className={`control ${className}`} {...props} />
})

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string
  error?: string
  hint?: string
  children: (a: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode
}) {
  const id = useId()
  const description = error || hint ? `${id}-description` : undefined
  return (
    <div className="field">
      <Label.Root htmlFor={id}>{label}</Label.Root>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': description })}
      {(error || hint) && (
        <p id={description} className={error ? 'field-error' : 'muted small'}>
          {error || hint}
        </p>
      )}
    </div>
  )
}

export function SelectField({
  options,
  value,
  onChange,
  ...props
}: {
  options: readonly { value: string; label: string }[]
  value: string
  onChange: (value: string) => void
} & Pick<
  ComponentProps<typeof Select.Trigger>,
  'id' | 'aria-label' | 'aria-describedby' | 'aria-invalid' | 'disabled'
>) {
  return (
    <Select.Root value={value} onValueChange={onChange} disabled={props.disabled}>
      <Select.Trigger className="control select-trigger" {...props}>
        <Select.Value />
        <Select.Icon asChild>
          <ChevronDown size={15} />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content position="popper" sideOffset={5} className="select-popup">
          <Select.ScrollUpButton className="select-scroll">
            <ChevronUp size={15} />
          </Select.ScrollUpButton>
          <Select.Viewport>
            {options.map((option) => (
              <Select.Item className="select-option" value={option.value} key={option.value}>
                <Select.ItemText>{option.label}</Select.ItemText>
                <Select.ItemIndicator>
                  <Check size={14} />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
          <Select.ScrollDownButton className="select-scroll">
            <ChevronDown size={15} />
          </Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}

export function Segments<T extends string>({
  label,
  value,
  items,
  onChange,
  children,
}: {
  label: string
  value: T
  items: readonly T[]
  onChange: (value: T) => void
  children: ReactNode
}) {
  return (
    <Tabs.Root value={value} onValueChange={(next) => onChange(next as T)} className="segment-root">
      <Tabs.List className="segments" aria-label={label}>
        {items.map((item) => (
          <Tabs.Trigger className="segment" key={item} value={item}>
            {item}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {items.map((item) => (
        <Tabs.Content className="segment-content" key={item} value={item}>
          {item === value ? children : null}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  )
}

/** One of a few short answers, all in view. Without `clearable`, one is always chosen. */
export function Choices<T extends string>({
  label,
  value,
  options,
  onChange,
  clearable,
  ...props
}: {
  label: string
  value: T | null
  options: readonly { value: T; label: string }[]
  onChange: (value: T | null) => void
  clearable?: boolean
  className?: string
  id?: string
  'aria-describedby'?: string
}) {
  return (
    <div {...props} className={`choices ${props.className ?? ''}`} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(clearable && option.value === value ? null : option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode
  tone?: 'neutral' | 'success' | 'amber' | 'accent'
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

export function Table({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={`table-scroll ${className}`} tabIndex={0} role="region" aria-label={label}>
      <table aria-label={label}>{children}</table>
    </div>
  )
}

export function Disclosure({
  label,
  children,
  ...props
}: { label: string; children: ReactNode } & Pick<
  ComponentProps<typeof Collapsible.Root>,
  'open' | 'defaultOpen' | 'onOpenChange'
>) {
  return (
    <Collapsible.Root className="disclosure" {...props}>
      <Collapsible.Trigger className="disclosure-trigger">
        {label}
        <ChevronDown size={16} />
      </Collapsible.Trigger>
      <Collapsible.Content className="disclosure-content">{children}</Collapsible.Content>
    </Collapsible.Root>
  )
}

export function Hint({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side="right" sideOffset={8} className="tooltip">
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
