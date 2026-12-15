import type { TrainingPlan } from '../../api/contracts'
import { isRest } from '../workouts/rest'
import { findExerciseGuidance, normalizeExercise } from './exerciseGuidance'
import { exerciseImages } from './exerciseImages'

export function guideModel(plan: TrainingPlan) {
  if (isRest(plan.workoutType) || !plan.exercises.length) throw new Error('No training session is available.')
  return {
    name: plan.title,
    date: plan.date,
    description: plan.subtitle,
    slug: plan.workoutType
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, ''),
    exercises: plan.exercises.map((exercise) => ({
      name: exercise.name,
      sets: exercise.setPrescription ?? (exercise.sets == null ? null : `${exercise.sets} sets`),
      plan: [
        exercise.reps && `Reps: ${exercise.reps}`,
        exercise.rir && `RIR: ${exercise.rir}`,
        exercise.rest && `Rest: ${exercise.rest}`,
        exercise.notes,
      ].filter(Boolean) as string[],
      images: exerciseImages[normalizeExercise(exercise.name)] ?? null,
      guidance: findExerciseGuidance(exercise.name),
    })),
  }
}
