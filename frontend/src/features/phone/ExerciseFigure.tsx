import { figureFor } from './figures'

/** Decoration: exercises without a drawing show nothing. `moving` shows a few reps, then holds the end position. */
export function ExerciseFigure({ name, moving = false }: { name: string; moving?: boolean }) {
  const figure = figureFor(name)
  if (!figure) return null
  return (
    <span key={figure} className="exercise-figure" aria-hidden="true">
      {moving && <img className="figure-start" src={`/exercises/figures/${figure}-start.webp`} alt="" />}
      <img className={moving ? 'figure-peak' : undefined} src={`/exercises/figures/${figure}-peak.webp`} alt="" />
    </span>
  )
}
