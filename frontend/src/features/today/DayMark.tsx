import { Check, Dumbbell, Minus, Moon, X } from 'lucide-react'
import type { DayStatus } from '../../api/contracts'

const icons = { DONE: Check, MISSED: X, TODAY: Dumbbell, PLANNED: Dumbbell, REST: Moon, NO_PLAN: Minus }

/** Always shown next to the status in words. */
export function DayMark({ status }: { status: DayStatus }) {
  const Icon = icons[status]
  return (
    <span className={`mark mark-${status.toLowerCase()}`} aria-hidden="true">
      <Icon size={16} />
    </span>
  )
}
