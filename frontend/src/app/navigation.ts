import { CalendarDays, CalendarRange, ClipboardList, Dumbbell, Grid3x3, Ruler, Settings, Sparkles } from 'lucide-react'

export const destinations = [
  { to: '/', label: 'Today', icon: CalendarDays },
  { to: '/workouts', label: 'Workouts', icon: Dumbbell },
  { to: '/routines', label: 'Routines', icon: CalendarRange },
  { to: '/training-year', label: 'Training year', icon: Grid3x3 },
  { to: '/measurements', label: 'Measurements', icon: Ruler },
  { to: '/daily-log', label: 'Daily log', icon: ClipboardList },
  { to: '/analysis', label: 'AI analysis', icon: Sparkles },
  { to: '/settings', label: 'Settings', icon: Settings },
]
