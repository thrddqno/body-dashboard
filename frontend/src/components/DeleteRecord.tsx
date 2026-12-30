import { useMutation } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { ApiError } from '../api/client'
import { Confirm } from './Confirm'
import { Button } from './ui'

/** A button that asks, then deletes one record for good. */
export function DeleteRecord({
  record,
  text,
  remove,
  onDeleted,
  onChanged,
}: {
  /** Such as "workout". */
  record: string
  /** Names the record and what goes with it. */
  text: string
  remove: () => Promise<void>
  onDeleted: () => void | Promise<void>
  /** It was changed elsewhere, so nothing was deleted and the screen is out of date. */
  onChanged: () => void
}) {
  const [asking, setAsking] = useState(false)
  const deletion = useMutation({
    mutationFn: remove,
    onSuccess: () => {
      toast.success(`${record[0]!.toUpperCase()}${record.slice(1)} deleted.`)
      return onDeleted()
    },
    onError: (error) => {
      toast.error(error.message)
      if (error instanceof ApiError && error.status === 409) onChanged()
    },
  })
  return (
    <>
      <Button className="delete-record" disabled={deletion.isPending} onClick={() => setAsking(true)}>
        <Trash2 size={16} aria-hidden="true" />
        {deletion.isPending ? 'Deleting…' : `Delete ${record}`}
      </Button>
      <Confirm
        open={asking}
        title={`Delete this ${record}?`}
        text={text}
        action={`Delete ${record}`}
        close={() => setAsking(false)}
        go={() => {
          setAsking(false)
          deletion.mutate()
        }}
      />
    </>
  )
}
