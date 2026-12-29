import {
  CalendarRange,
  ClipboardList,
  Dumbbell,
  Grid3x3,
  Moon,
  Plug,
  Ruler,
  Sparkles,
  SunMedium,
  Target,
} from 'lucide-react'
import { Navigate, useOutletContext } from 'react-router-dom'
import type { ShellContext, ThemePreference } from '../components/AppShell'
import { SettingsList, type SettingsGroup, type SettingsItem } from '../features/settings/SettingsList'
import { mobileMedia, useMedia } from '../hooks/useMedia'

const records: SettingsGroup = {
  title: 'Your records',
  items: [
    { kind: 'link', to: '/daily-log', label: 'Daily log', detail: 'Any day', icon: ClipboardList },
    {
      kind: 'link',
      to: '/measurements',
      label: 'Measurements',
      detail: 'Weight, waist and body fat',
      icon: Ruler,
    },
    { kind: 'link', to: '/analysis', label: 'AI analysis', detail: 'Last saved weekly analysis', icon: Sparkles },
  ],
}

const training: SettingsGroup = {
  title: 'Training',
  items: [
    { kind: 'link', to: '/routines', label: 'Routines', detail: 'Your week and its exercises', icon: CalendarRange },
    { kind: 'link', to: '/training-year', label: 'Training year', detail: 'Sets and kg, day by day', icon: Grid3x3 },
  ],
}

const goalsItem: SettingsItem = {
  kind: 'link',
  to: '/settings/goals',
  label: 'Goals',
  detail: 'Weight and calorie targets',
  icon: Target,
}

const themes: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'Same as phone' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

const credit: SettingsItem = {
  kind: 'link',
  to: 'https://repdb.co',
  label: 'Exercise data by RepDB',
  detail: 'repdb.co',
  icon: Dumbbell,
}

/** The hub for records and settings. The app adds its own groups in local/PhoneMore.tsx. */
export function MoreHub(props: {
  attention?: SettingsGroup
  computer: SettingsGroup
  preferences?: SettingsItem[]
  privacy?: SettingsGroup
  about?: SettingsItem[]
}) {
  const mobile = useMedia(mobileMedia)
  const { theme, preference, setPreference } = useOutletContext<ShellContext>()
  if (!mobile) return <Navigate to="/" replace />
  const appearance: SettingsItem = {
    kind: 'choice',
    label: 'Appearance',
    icon: theme === 'dark' ? Moon : SunMedium,
    value: preference,
    options: themes,
    onChange: (value) => setPreference(value as ThemePreference),
  }
  const groups = [
    props.attention,
    training,
    records,
    { ...props.computer, items: [...props.computer.items, goalsItem] },
    { title: 'Preferences', items: [appearance, ...(props.preferences ?? [])] },
    props.privacy,
    { title: 'About', items: [...(props.about ?? []), credit] },
  ].filter((group) => group !== undefined)
  return (
    <div className="phone-page">
      <header className="phone-title">
        <h1>More</h1>
      </header>
      <SettingsList groups={groups} />
    </div>
  )
}

export function MorePage() {
  return (
    <MoreHub
      computer={{
        title: 'Connections',
        items: [
          { kind: 'link', to: '/settings/ai', label: 'AI connector', detail: 'Writes the analysis', icon: Sparkles },
          {
            kind: 'link',
            to: '/settings/mcp',
            label: 'MCP',
            detail: 'Lets AI assistants use your records',
            icon: Plug,
          },
        ],
      }}
    />
  )
}
