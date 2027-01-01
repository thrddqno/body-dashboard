import { ValueDialog } from '../../components/ValueDialog'
import type { Workout } from '../../api/contracts'
import { useCorrection } from './useCorrection'

/** The dialogs for a finished workout's note and length. */
export function WorkoutValues({
  workout,
  open,
  close,
  ...dialog
}: {
  workout: Workout | null | undefined
  open: 'note' | 'time' | null
  close: () => void
  mobile: boolean
  onDirty: (dirty: boolean) => void
  ask: (close: () => void) => void
}) {
  const note = useCorrection(workout, 'Note saved.', close)
  const time = useCorrection(workout, 'Time saved.', close)
  return (
    <>
      <ValueDialog
        {...dialog}
        open={open === 'note'}
        close={close}
        title="Workout note"
        description="Saved with this workout."
        label="Note"
        saved={workout?.notes ?? ''}
        save={note}
        submit={(notes) => note.submit({ notes: notes || null })}
      />
      <ValueDialog
        {...dialog}
        open={open === 'time'}
        close={close}
        title="Workout time"
        description="How long it took, in minutes."
        label="Minutes"
        minutes
        saved={String(workout?.durationMinutes ?? '')}
        save={time}
        submit={(minutes) => time.submit({ durationMinutes: Number(minutes) })}
      />
    </>
  )
}
