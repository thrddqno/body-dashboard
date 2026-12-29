import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import type { TrainingPlan } from '../api/contracts'
import { queries } from '../api/queries'
import { isRest, nameKey } from '../features/workouts/rest'

export function usePlanSuggestions(date: string, apply: (plan: TrainingPlan | null) => void) {
  const cache = useQueryClient()
  const requestId = useRef(0)
  const [state, setState] = useState<{ status: 'idle' | 'loading' | 'missing' | 'error'; error: Error | null }>({
    status: 'idle',
    error: null,
  })
  useEffect(
    () => () => {
      requestId.current++
    },
    [],
  )
  async function load(type: string) {
    const request = ++requestId.current
    if (isRest(type)) {
      setState({ status: 'idle', error: null })
      return
    }
    setState({ status: 'loading', error: null })
    try {
      const result = await cache.fetchQuery(queries.plan(date, type))
      if (request !== requestId.current) return
      const matching = result && nameKey(result.workoutType) === nameKey(type) ? result : null
      apply(matching)
      setState({ status: matching ? 'idle' : 'missing', error: null })
    } catch (error) {
      if (request !== requestId.current) return
      setState({
        status: 'error',
        error: error instanceof Error ? error : new Error('Could not load planned exercises.'),
      })
    }
  }
  return {
    ...state,
    load,
    dismiss: () => {
      requestId.current++
      setState({ status: 'missing', error: null })
    },
  }
}
