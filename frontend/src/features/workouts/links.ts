import type { DashboardDay } from '../../api/contracts'

export function workoutLogUrl(date: string, type?: string, id?: string | number) {
  const params = new URLSearchParams({ log: date })
  if (type) params.set('type', type)
  if (id != null) params.set('id', String(id))
  return `/workouts?${params}`
}

/** Logging on a phone continues the day's planned workout record, if there is one. */
export function sessionUrl(date: string, day?: DashboardDay) {
  if (day?.date !== date || day.status === 'DONE') return workoutLogUrl(date)
  const planned = day.session?.status === 'PLANNED' ? day.session.id : undefined
  return workoutLogUrl(date, day.workoutType ?? undefined, planned)
}
