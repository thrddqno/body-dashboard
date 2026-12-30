/** Today on another day. Today itself has no date in its address, so it is still today tomorrow. */
export const dayUrl = (date: string, today: string) => (date === today ? '/' : `/?date=${date}`)
/** The picture of a day, only in the phone app. */
export const shareDayUrl = (date: string) => `/day/${date}?share`
