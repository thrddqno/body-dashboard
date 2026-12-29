export const isRest = (type: string | null | undefined) => type?.trim().toUpperCase() === 'REST'

/** RoutineService.nameKey: UPPER_A, "Upper A" and "upper-a" are the same routine. */
export const nameKey = (name: string) => name.toLowerCase().replace(/[\s_-]+/g, '')
