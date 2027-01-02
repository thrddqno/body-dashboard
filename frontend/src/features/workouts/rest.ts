/** WorkoutWeek.isRest: an easy walk is no gym day either. */
export const isRest = (type: string | null | undefined) => nameKey(type ?? '') === 'rest' || isActiveRecovery(type)
export const isActiveRecovery = (type: string | null | undefined) => nameKey(type ?? '') === 'activerecovery'

/** RoutineService.nameKey: UPPER_A, "Upper A" and "upper-a" are the same routine. */
export const nameKey = (name: string) => name.toLowerCase().replace(/[\s_-]+/g, '')
