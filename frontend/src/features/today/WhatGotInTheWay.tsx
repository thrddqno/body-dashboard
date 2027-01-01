import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId } from 'react'
import { api } from '../../api/client'
import type { MissedReason } from '../../api/contracts'
import { invalidateMissedReason } from '../../api/queries'
import { Choices } from '../../components/ui'
import { missedReasonOptions } from './missedReasons'

/** Optional, and saved by the tap itself. */
export function WhatGotInTheWay({ date, saved }: { date: string; saved: MissedReason | null }) {
  const cache = useQueryClient()
  const hint = useId()
  const save = useMutation({
    mutationFn: (reason: MissedReason | null) => api.saveMissedReason(date, reason),
    onSuccess: () => invalidateMissedReason(cache),
    // One after the other, so the last tap is also the last one saved.
    scope: { id: `missed-reason ${date}` },
  })
  // The tapped one until the day is loaded again. After a failure, the saved one is back.
  const value = save.isPending ? save.variables : saved
  return (
    <div className="missed-reason">
      <h3>What got in the way?</h3>
      <Choices
        clearable
        label="What got in the way?"
        aria-describedby={hint}
        value={value}
        options={missedReasonOptions}
        onChange={(reason) => save.mutate(reason)}
      />
      {save.isError ? (
        <p role="alert" id={hint} className="field-error">
          Not saved. {save.error.message}
        </p>
      ) : (
        <p role="status" id={hint}>
          {save.isPending
            ? 'Saving…'
            : value
              ? 'Saved. Your weekly plan can use this.'
              : 'Optional. It helps your weekly plan spot patterns.'}
        </p>
      )}
    </div>
  )
}
