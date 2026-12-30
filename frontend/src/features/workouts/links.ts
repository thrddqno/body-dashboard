/** Skips the preview: today's workout starts when the page opens. */
export const startUrl = (date: string, type?: string) => `${workoutLogUrl(date, type)}${type ? '&' : '?'}start`

export function workoutLogUrl(date: string, type?: string, id?: string | number) {
  const params = new URLSearchParams()
  if (type) params.set('type', type)
  if (id != null) params.set('id', String(id))
  const query = params.toString()
  return `/workout/${date}${query && `?${query}`}`
}
