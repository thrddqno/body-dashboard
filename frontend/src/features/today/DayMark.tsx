import { ArrowRight, Check, Dumbbell, Moon, X } from 'lucide-react'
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

/** Always shown next to the status in words. */
export function DayMark({ status }: { status: DayStatus }) {
  const shown = shownStatus(status)
  const Icon = icons[shown]
  return (
    <span className={`mark mark-${shown.toLowerCase()}`} aria-hidden="true">
      {Icon && <Icon size={16} />}
    </span>
  )
}
