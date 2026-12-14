import { CalendarDays, ClipboardList, Dumbbell, Ruler, Sparkles, Settings } from 'lucide-react'

export const destinations = [
  { to: '/', label: 'Today', short: 'Today', icon: CalendarDays },
  { to: '/workouts', label: 'Workouts', short: 'Workouts', icon: Dumbbell },
  { to: '/measurements', label: 'Measurements', short: 'Measures', icon: Ruler },
  { to: '/daily-log', label: 'Daily log', short: 'Daily log', icon: ClipboardList },
  { to: '/analysis', label: 'AI analysis', short: 'AI analysis', icon: Sparkles },
  { to: '/settings', label: 'Settings', short: 'Settings', icon: Settings },
]
