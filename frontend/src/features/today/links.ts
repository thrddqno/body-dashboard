/** Today on another day. Today itself has no date in its address, so it is still today tomorrow. */
export const dayUrl = (date: string, today: string) => (date === today ? '/' : `/?date=${date}`)
/** The open check-in of a day, at its first field, its sleep times or its notes. */
export const checkInUrl = (date: string, today: string, part: 'sleep' | 'notes' | '' = '') =>
  `/?${date === today ? '' : `date=${date}&`}check-in${part && `=${part}`}`
/** The picture of a day, only in the phone app. */
export const shareDayUrl = (date: string) => `/day/${date}?share`
