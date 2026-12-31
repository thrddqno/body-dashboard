import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { toast } from 'sonner'

export function useSave<T, R>({
  save,
  success,
  onCommitted,
  onSaved,
}: {
  save: (payload: T) => Promise<R>
  /** Leave out when the next screen already says it. */
  success?: string | ((result: R) => string)
  /** The save stays pending until a returned promise settles. */
  onCommitted?: (result: R) => unknown
  onSaved?: (result: R) => void
}) {
  const failureToast = useRef<string | number | undefined>(undefined)
  const inFlight = useRef(false)
  const lastSubmit = useRef<(() => void) | undefined>(undefined)

  useEffect(
    () => () => {
      if (failureToast.current !== undefined) toast.dismiss(failureToast.current)
    },
    [],
  )

  const mutation = useMutation({ mutationFn: (payload: T) => save(payload), onSuccess: onCommitted })

  /** @param saved called once this payload is stored, also when that took a retry */
  function submit(payload: T, saved?: (result: R) => void) {
    if (inFlight.current) return
    inFlight.current = true
    lastSubmit.current = () => submit(payload, saved)
    if (failureToast.current !== undefined) toast.dismiss(failureToast.current)
    void mutation
      .mutateAsync(payload, {
        onSuccess: (result) => {
          if (success) toast.success(typeof success === 'function' ? success(result) : success)
          saved?.(result)
          onSaved?.(result)
        },
        onError: (error) => {
          failureToast.current = toast.error(error.message, {
            action: { label: 'Retry', onClick: () => submit(payload, saved) },
          })
        },
      })
      .catch(() => undefined)
      .finally(() => {
        inFlight.current = false
      })
  }

  function clear() {
    if (failureToast.current !== undefined) toast.dismiss(failureToast.current)
    mutation.reset()
  }

  return {
    ...mutation,
    clear,
    submit,
    retry: () => {
      if (mutation.isError) lastSubmit.current?.()
    },
  }
}
