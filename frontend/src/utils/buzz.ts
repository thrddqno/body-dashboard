/** A short vibration, on phones that can. Never the only sign that something happened. */
export const buzz = (pattern: number | number[] = 15) => void navigator.vibrate?.(pattern)
