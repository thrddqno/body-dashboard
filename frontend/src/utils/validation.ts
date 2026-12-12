export function numberFrom(text: string) {
  return text.trim() === '' ? null : Number(text)
}

export function numberError(text: string, limits: { min: number; max: number; decimals?: number; required?: boolean }) {
  const value = numberFrom(text)
  if (value === null) return limits.required ? 'Enter a value.' : undefined
  const decimals = limits.decimals ?? 0
  const pattern = decimals ? new RegExp(`^(?:\\d+(?:\\.\\d{0,${decimals}})?|\\.\\d{1,${decimals}})$`) : /^\d+$/
  if (!Number.isFinite(value) || value < limits.min || value > limits.max) {
    return `Enter a value from ${limits.min} to ${limits.max}.`
  }
  if (!pattern.test(text.trim())) return decimals ? `Use up to ${decimals} decimal places.` : 'Enter a whole number.'
}

export function fieldErrors(errors: Record<string, string | undefined>): Record<string, string> {
  return Object.fromEntries(Object.entries(errors).filter((entry): entry is [string, string] => Boolean(entry[1])))
}

export const integerLimits = { min: 0, max: 2_147_483_647 }
