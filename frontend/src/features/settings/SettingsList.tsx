import { Check, ChevronRight, ExternalLink, type LucideIcon } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ModalForm } from '../../components/ModalForm'
import { mobileMedia, useMedia } from '../../hooks/useMedia'

type Option = { value: string; label: string }

/** One row. To add a setting, add one of these to a screen's groups. */
export type SettingsItem = {
  label: string
  icon?: LucideIcon
  detail?: ReactNode
  attention?: boolean
  disabled?: boolean
} & (
  | { kind: 'info'; value: ReactNode }
  /** Opens another screen, or a website in the browser. */
  | { kind: 'link'; to: string; value?: ReactNode }
  | { kind: 'action'; onSelect: () => void }
  | { kind: 'toggle'; checked: boolean; onChange: (checked: boolean) => void }
  /** Uses the phone's own clock. */
  | { kind: 'time'; value: string; onChange: (time: string) => void }
  /** Picks one option in a sheet. */
  | { kind: 'choice'; value: string; options: readonly Option[]; onChange: (value: string) => void }
  /** Opens a form in a sheet. */
  | { kind: 'edit'; title: string; hint?: string; value?: ReactNode; form: (close: () => void) => ReactNode }
)

export type SettingsGroup = { title?: string; note?: ReactNode; items: SettingsItem[] }

function RowContent({ item, value, end }: { item: SettingsItem; value?: ReactNode; end?: ReactNode }) {
  const { icon: Icon, label, detail, attention } = item
  return (
    <>
      {Icon && (
        <span className={`row-icon ${attention ? 'row-attention' : ''}`}>
          <Icon size={20} aria-hidden="true" />
        </span>
      )}
      <span className="row-text">
        <strong>{label}</strong>
        {detail && <span className="muted small">{detail}</span>}
      </span>
      {value != null && <span className="row-value">{value}</span>}
      {end}
    </>
  )
}

const chevron = <ChevronRight size={20} className="row-end" aria-hidden="true" />

function TimeRow({ item }: { item: Extract<SettingsItem, { kind: 'time' }> }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <label className="phone-row" onClick={() => !item.disabled && input.current?.showPicker()}>
      <RowContent
        item={item}
        end={
          <input
            ref={input}
            type="time"
            className="row-time"
            value={item.value}
            disabled={item.disabled}
            onChange={(event) => event.target.value && item.onChange(event.target.value)}
          />
        }
      />
    </label>
  )
}

function SheetRow({ item }: { item: Extract<SettingsItem, { kind: 'choice' | 'edit' }> }) {
  const [open, setOpen] = useState(false)
  const mobile = useMedia(mobileMedia)
  const close = () => setOpen(false)
  return (
    <ModalForm
      mobile={mobile}
      open={open}
      onOpenChange={setOpen}
      title={item.kind === 'edit' ? item.title : item.label}
      description={item.kind === 'edit' ? item.hint : undefined}
      trigger={
        <button type="button" className="phone-row" disabled={item.disabled}>
          <RowContent
            item={item}
            value={
              item.kind === 'edit' ? item.value : item.options.find((option) => option.value === item.value)?.label
            }
            end={chevron}
          />
        </button>
      }
    >
      {item.kind === 'edit' ? (
        item.form(close)
      ) : (
        <div className="choice-list" role="radiogroup" aria-label={item.label}>
          {item.options.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={value === item.value}
              className="phone-row"
              onClick={() => {
                if (value !== item.value) item.onChange(value)
                close()
              }}
            >
              <span className="row-text">{label}</span>
              {value === item.value && <Check size={20} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </ModalForm>
  )
}

function SettingsRow({ item }: { item: SettingsItem }) {
  switch (item.kind) {
    case 'info':
      return (
        <div className="phone-row">
          <RowContent item={item} value={item.value} />
        </div>
      )
    case 'link':
      return item.to.startsWith('https:') ? (
        <a className="phone-row" href={item.to} target="_blank" rel="noreferrer">
          <RowContent
            item={item}
            value={item.value}
            end={<ExternalLink size={18} className="row-end" aria-hidden="true" />}
          />
        </a>
      ) : (
        <Link className="phone-row" to={item.to}>
          <RowContent item={item} value={item.value} end={chevron} />
        </Link>
      )
    case 'action':
      return (
        <button type="button" className="phone-row" disabled={item.disabled} onClick={item.onSelect}>
          <RowContent item={item} />
        </button>
      )
    case 'toggle':
      return (
        <button
          type="button"
          role="switch"
          aria-checked={item.checked}
          className="phone-row"
          disabled={item.disabled}
          onClick={() => item.onChange(!item.checked)}
        >
          <RowContent item={item} end={<span className="switch" aria-hidden="true" />} />
        </button>
      )
    case 'time':
      return <TimeRow item={item} />
    default:
      return <SheetRow item={item} />
  }
}

/** Phone settings, drawn from plain data so every screen looks and works the same. */
export function SettingsList({ groups }: { groups: SettingsGroup[] }) {
  return (
    <div className="settings-list">
      {groups.map((group, index) => (
        <section key={group.title ?? index} className="settings-group" aria-label={group.title}>
          {group.title && <h2>{group.title}</h2>}
          {group.items.length > 0 && (
            <div className="phone-list">
              {group.items.map((item) => (
                <SettingsRow key={item.label} item={item} />
              ))}
            </div>
          )}
          {group.note && <div className="settings-note">{group.note}</div>}
        </section>
      ))}
    </div>
  )
}
