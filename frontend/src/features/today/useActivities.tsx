import { Activity as ActivityIcon } from 'lucide-react'
import { useState } from 'react'
import type { Activity, DashboardDay } from '../../api/contracts'
import { ModalForm } from '../../components/ModalForm'
import { Button } from '../../components/ui'
import { durationText } from '../../utils/format'
import { ActivityForm } from './ActivityForm'

/** What was done outside the gym on this day, for the main card: the list with its dialog, and a way to add one. */
export function useActivities({
  day,
  today,
  mobile,
  onDirty,
  ask,
}: {
  day: DashboardDay
  today: string
  mobile: boolean
  onDirty: (dirty: boolean) => void
  ask: (close: () => void) => void
}) {
  const [open, setOpen] = useState<Activity | 'new' | null>(null)
  // Kept while the dialog closes, so its words do not change on the way out.
  const [shown, setShown] = useState<Activity | null>(null)
  const show = (activity: Activity | null) => {
    setShown(activity)
    setOpen(activity ?? 'new')
  }
  const close = () => setOpen(null)
  return {
    menu: day.date <= today ? [{ label: 'Add an activity', onSelect: () => show(null) }] : [],
    list: day.activities.length > 0 && (
      <div className="activities">
        <h3>Also this day</h3>
        <ul>
          {day.activities.map((activity) => (
            <li key={activity.id}>
              <ActivityIcon size={18} aria-hidden="true" />
              <span>
                <strong>{activity.name}</strong>
                {activity.minutes != null && ` ${durationText(activity.minutes)}`}
                {activity.note && <span className="activity-note">{activity.note}</span>}
              </span>
              <Button variant="ghost" aria-label={`Edit ${activity.name}`} onClick={() => show(activity)}>
                Edit
              </Button>
            </li>
          ))}
        </ul>
      </div>
    ),
    dialog: (
      <ModalForm
        mobile={mobile}
        open={open !== null}
        onOpenChange={(next) => !next && ask(close)}
        title={shown ? 'Edit activity' : 'Add an activity'}
        description="Anything active outside the gym. It does not count as a gym day."
      >
        <ActivityForm date={day.date} today={today} activity={shown} close={close} onDirty={onDirty} />
      </ModalForm>
    ),
  }
}
