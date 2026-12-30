export function workoutLogUrl(date: string, type?: string, id?: string | number) {
  const params = new URLSearchParams()
  if (type) params.set('type', type)
  if (id != null) params.set('id', String(id))
  const query = params.toString()
  return `/workout/${date}${query && `?${query}`}`
}
