import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '../../api/client'
import { queries } from '../../api/queries'

const mutationKey = ['analysis', 'generate'] as const

export function useGenerateAnalysis() {
  const cache = useQueryClient()
  const isPending = useIsMutating({ mutationKey }) > 0
  const mutation = useMutation({
    mutationKey,
    mutationFn: api.generateAnalysis,
    retry: false,
    onMutate: () =>
      toast.loading('Generating weekly analysis…', {
        description: 'You can keep using the dashboard while this runs.',
      }),
    // Mutation callbacks keep running when the analysis page unmounts.
    onSuccess: async (result, _variables, toastId) => {
      await cache.cancelQueries({ queryKey: queries.analysis().queryKey })
      cache.setQueryData(queries.analysis().queryKey, result)
      toast.success('Weekly analysis saved.', { id: toastId, description: undefined, duration: 5000 })
    },
    onError: (error, _variables, toastId) => {
      toast.error('Could not generate weekly analysis.', {
        id: toastId,
        description: error.message,
        duration: 10000,
        action: { label: 'Retry', onClick: () => generate() },
      })
    },
  })

  function generate() {
    if (cache.isMutating({ mutationKey })) return
    mutation.mutate()
  }

  return { generate, isPending }
}
