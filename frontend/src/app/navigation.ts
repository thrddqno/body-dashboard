import {
  Bell,
  CalendarDays,
  ChartLine,
  CircleUserRound,
  Dumbbell,
  HeartPulse,
  Plug,
  RefreshCw,
  Sparkles,
  SunMoon,
  Target,
  type LucideIcon,
} from 'lucide-react'
import { isApp } from '../api/client'

export type Tab = { to: string; label: string }
type Section = Tab & {
  icon: LucideIcon
  tabs?: readonly Tab[]
  /** Pages of this section that live at another address. */
  also?: string
}

export const trainingTabs: readonly Tab[] = [
  { to: '/training', label: 'Plan' },
  { to: '/training/history', label: 'History' },
  { to: '/training/year', label: 'Year' },
]
export const progressTabs: readonly Tab[] = [
  { to: '/progress', label: 'Body' },
  { to: '/progress/daily', label: 'Daily log' },
  { to: '/progress/analysis', label: 'AI analysis' },
]

/** The only list of sections. The website and the phone both draw it. */
export const sections: readonly Section[] = [
  { to: '/', label: 'Today', icon: CalendarDays, also: '/workout' },
  { to: '/training', label: 'Training', icon: Dumbbell, tabs: trainingTabs },
  { to: '/progress', label: 'Progress', icon: ChartLine, tabs: progressTabs, also: '/daily-log' },
  { to: '/you', label: 'You', icon: CircleUserRound },
]

const within = (path: string, parent: string) => path === parent || path.startsWith(`${parent}/`)
export const inSection = ({ to, also }: Section, path: string) =>
  within(path, to) || (also != null && within(path, also))

const phone = { to: '/you/reminders', label: 'Reminders', detail: 'When something is still missing', icon: Bell }
// The phone reaches only the sync endpoint, so AI and assistants are set up on the PC.
const web = [
  { to: '/you/ai', label: 'AI', detail: 'Writes the weekly analysis', icon: Sparkles },
  { to: '/you/assistants', label: 'Assistants', detail: 'Let AI assistants use your records', icon: Plug },
]
/** The categories under You. */
export const youPages = [
  { to: '/you/goals', label: 'Goals', detail: 'Weight and calorie targets', icon: Target },
  { to: '/you/appearance', label: 'Appearance', detail: 'Light or dark', icon: SunMoon },
  { to: '/you/health', label: 'Sleep and steps', detail: 'From Mi Fitness', icon: HeartPulse },
  ...(isApp ? [phone] : web),
  { to: '/you/data', label: 'Data and sync', detail: 'Where your records are kept', icon: RefreshCw },
]
