import { useQuery } from '@tanstack/react-query'
import { exerciseFor, exercisesQuery, figureFor } from './catalog'

/** Decoration: exercises without a drawing show nothing. `moving` shows a few reps, then holds the end position. */
export function ExerciseFigure({ name, moving = false }: { name: string; moving?: boolean }) {
  useQuery(exercisesQuery)
  const figure = figureFor(name)
  if (!figure) return null
  const moves = moving && exerciseFor(name)?.moves !== false
  return (
    <span key={figure} className="exercise-figure" aria-hidden="true">
      {moves && <img className="figure-start" src={`/exercises/${figure}-start.webp`} alt="" />}
      <img className={moves ? 'figure-peak' : undefined} src={`/exercises/${figure}-peak.webp`} alt="" loading="lazy" />
    </span>
  )
}
