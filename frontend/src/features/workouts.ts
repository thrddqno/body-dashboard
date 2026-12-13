import type { TrainingPlan, Workout, WorkoutSummary } from '../api/contracts'

export function scheduledStatus(date: string, today: string, plan: TrainingPlan | null | undefined, records: WorkoutSummary[]) {
  const training = records.filter(record => record.workoutType !== 'REST')
  if (training.some(record => record.status === 'COMPLETED')) return 'Done'
  if (training.some(record => record.status === 'MISSED')) return 'Missed'
  if (training.some(record => record.status === 'PLANNED')) return date < today ? 'Missed' : date === today ? 'Today' : 'Planned'
  if (plan?.workoutType === 'REST' || records.some(record => record.workoutType === 'REST')) return 'Rest'
  if (!plan) return 'No plan'
  if (date < today) return 'Missed'
  return date === today ? 'Today' : 'Planned'
}

export function workoutLogUrl(date: string, type?: string) {
  const params = new URLSearchParams({ log: date })
  if (type) params.set('type', type)
  return `/workouts?${params}`
}

export function previousExercise(workouts: Workout[], date: string, name: string, excludeId?: number) {
  const normalized = name.trim().toLowerCase()
  for (const workout of workouts) {
    if (workout.id === excludeId || workout.date >= date || workout.status !== 'COMPLETED') continue
    const exercise = workout.exercises.find(item => item.exerciseName.trim().toLowerCase() === normalized && item.sets.length > 0)
    if (exercise) return { date: workout.date, sets: exercise.sets }
  }
  return null
}
