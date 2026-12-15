export function sleepMinutes(start: string, end: string) {
  if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) return null
  if ([start, end].some((value) => Number(value.slice(0, 2)) > 23 || Number(value.slice(3)) > 59)) return null
  const toMinutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
  const duration = (toMinutes(end) - toMinutes(start) + 1440) % 1440
  return duration || null
}
