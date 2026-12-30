import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { isApp } from '../../api/client'
import { Confirm } from '../../components/Confirm'
import { loggedSets, type WorkoutDraft } from './draft'
import { draftQuery, saveDraft } from './draftStorage'

/** Asks, then throws away the workout in progress. */
export function DiscardWorkout({
  draft,
  open,
  close,
  onDiscarded,
}: {
  draft: WorkoutDraft
  open: boolean
  close: () => void
  onDiscarded?: () => void
}) {
  const cache = useQueryClient()
  const sets = loggedSets(draft)
  async function discard() {
    close()
    try {
      await saveDraft(null)
    } catch {
      toast.error('The workout could not be discarded. Try again.')
      return
    }
    cache.setQueryData(draftQuery.queryKey, null)
    if (isApp) void import('../../local/live').then(({ hideLive }) => hideLive())
    onDiscarded?.()
  }
  return (
    <Confirm
      open={open}
      title="Discard this workout?"
      text={sets ? `Its ${sets} logged ${sets === 1 ? 'set' : 'sets'} will be lost.` : 'Nothing was logged in it.'}
      action="Discard workout"
      cancel="Keep"
      close={close}
      go={() => void discard()}
    />
  )
}
