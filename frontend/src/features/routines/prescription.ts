import type { LastExercise, PlanExercise } from '../../api/contracts'
import { muscleHeat } from '../exercises/muscles'

export const repChoices = ['5', '6-8', '8-12', '10-15']

/** "8 – 12" and "8-12" are the same. */
export const plainReps = (reps: string | null) => reps?.replace(/\s*[–—-]\s*/g, '-').trim() ?? ''

/** From and to, or null for text such as "10 per side". */
export function repRange(reps: string | null): [string, string] | null {
  const match = /^(\d+)(?:-(\d+))?$/.exec(plainReps(reps))
  return match && [match[1]!, match[2] ?? match[1]!]
}

/** An error, or the reps as stored. */
export function toReps(from: string, to: string): { reps?: string; error?: string } {
  const numbers = [from, to || from].map((value) => (/^\d{1,3}$/.test(value.trim()) ? Number(value) : 0))
  const [low, high] = numbers as [number, number]
  if (low < 1 || high < 1) return { error: 'Enter reps from 1 to 999.' }
  if (high < low) return { error: 'The second number must be the larger one.' }
  return { reps: low === high ? String(low) : `${low}-${high}` }
}

/** What a newly added exercise starts from: what you did last time, or 3 sets of 8 to 12. */
export function startingPlan(name: string, last: LastExercise | null): PlanExercise {
  const working = last?.sets.filter((set) => !set.warmup) ?? []
  const reps = working.map((set) => set.reps)
  return {
    name,
    sets: working.length ? Math.min(working.length, 20) : 3,
    setPrescription: null,
    reps: reps.length ? toReps(String(Math.min(...reps)), String(Math.max(...reps))).reps! : '8-12',
    rir: null,
    rest: null,
    notes: null,
  }
}

/** Such as "3 sets of 8 to 12". */
export function planText({ sets, setPrescription, reps, rest }: PlanExercise) {
  const count = setPrescription ?? (sets == null ? '' : `${sets} ${sets === 1 ? 'set' : 'sets'}`)
  const range = plainReps(reps).replace(/^(\d+)-(\d+)$/, '$1 to $2')
  const work = count && range ? `${count} of ${range}` : count || (range && `${range} reps`)
  return [work, rest && `${rest} rest`].filter(Boolean).join(', ') || 'No sets chosen'
}

/** How hard a routine works each muscle, from 0 to 1. */
export const plannedHeat = (exercises: PlanExercise[]) =>
  muscleHeat(
    exercises.map(({ name, sets }) => ({
      exerciseName: name,
      sets: Array.from({ length: sets ?? 3 }, () => ({ warmup: false })),
    })),
  ).heat
