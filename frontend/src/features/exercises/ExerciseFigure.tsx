import { useQuery } from '@tanstack/react-query'
import { Dumbbell } from 'lucide-react'
import { exerciseFor, exercisesQuery, figureFor } from './catalog'

/**
 * Decoration: exercises without a drawing show nothing, or a dumbbell in the same place with `fallback`. `moving` shows
 * a few reps, then holds the end position.
 */
export function ExerciseFigure({
  name,
  moving = false,
  fallback = false,
}: {
  name: string
  moving?: boolean
  fallback?: boolean
}) {
  useQuery(exercisesQuery)
  const figure = figureFor(name)
  if (!figure)
    return fallback ? (
      <span className="exercise-figure figure-none" aria-hidden="true">
        <Dumbbell />
      </span>
    ) : null
  const moves = moving && exerciseFor(name)?.moves !== false
  return (
    <span key={figure} className="exercise-figure" aria-hidden="true">
      {moves && <img className="figure-start" src={`/exercises/${figure}-start.webp`} alt="" />}
      <img className={moves ? 'figure-peak' : undefined} src={`/exercises/${figure}-peak.webp`} alt="" loading="lazy" />
    </span>
  )
}
