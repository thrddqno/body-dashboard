import { Activity, ArrowRight, Check, Dumbbell, Moon, X } from 'lucide-react'
import type { DayStatus } from '../../api/contracts'
import { shownStatus } from './status'

const icons = {
  DONE: Check,
  MISSED: X,
  TODAY: Dumbbell,
  PLANNED: Dumbbell,
  REST: Moon,
  MOVED: ArrowRight,
  NO_PLAN: null,
}

/** Always shown next to the same in words. `active` is for a day without a workout that still had an activity. */
export function DayMark({ status, active }: { status: DayStatus; active?: boolean }) {
  const shown = shownStatus(status)
  const Icon = active ? Activity : icons[shown]
  return (
    <span className={`mark mark-${active ? 'active' : shown.toLowerCase()}`} aria-hidden="true">
      {Icon && <Icon size={16} />}
    </span>
  )
}
