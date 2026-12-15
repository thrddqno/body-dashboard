export function workoutLogUrl(date: string, type?: string) {
  const params = new URLSearchParams({ log: date })
  if (type) params.set('type', type)
  return `/workouts?${params}`
}
