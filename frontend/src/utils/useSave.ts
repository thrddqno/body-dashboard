import { useEffect, useRef } from 'react'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'

export function useSave<T, R>({
  save,
  success,
  onCommitted,
  onSaved,
}: {
  save: (payload: T) => Promise<R>
  success: string | ((result: R) => string)
  onCommitted?: (result: R) => void
  onSaved?: (result: R) => void
}) {
  const failureToast = useRef<string | number | undefined>(undefined)
  const inFlight = useRef(false)

  useEffect(
    () => () => {
      if (failureToast.current !== undefined) toast.dismiss(failureToast.current)
    },
    [],
  )

  const mutation = useMutation({ mutationFn: (payload: T) => save(payload), onSuccess: onCommitted })

  function submit(payload: T) {
    if (inFlight.current) return
    inFlight.current = true
    if (failureToast.current !== undefined) toast.dismiss(failureToast.current)
    void mutation
      .mutateAsync(payload, {
        onSuccess: (result) => {
          toast.success(typeof success === 'function' ? success(result) : success)
          onSaved?.(result)
        },
        onError: (error) => {
          failureToast.current = toast.error(error.message, {
            action: { label: 'Retry', onClick: () => submit(payload) },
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
      if (mutation.isError) submit(mutation.variables)
    },
  }
}
