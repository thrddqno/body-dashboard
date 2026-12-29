import { CalendarDays, ClipboardList, Dumbbell, Ruler, Settings, Sparkles } from 'lucide-react'

export const destinations = [
  { to: '/', label: 'Today', icon: CalendarDays },
  { to: '/workouts', label: 'Workouts', icon: Dumbbell },
  { to: '/measurements', label: 'Measurements', icon: Ruler },
  { to: '/daily-log', label: 'Daily log', icon: ClipboardList },
  { to: '/analysis', label: 'AI analysis', icon: Sparkles },
  { to: '/settings', label: 'Settings', icon: Settings },
]
