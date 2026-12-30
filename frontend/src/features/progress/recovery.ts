export type RecoveryMetric = 'sleepMinutes' | 'steps'

/** Where each darker square starts. Only for coloring: no target or verdict depends on it. */
const starts = { sleepMinutes: [1, 360, 420, 480], steps: [1, 5_000, 7_500, 10_000] }

/** 0 without a value, then 1 to 4. */
export const recoveryLevel = (metric: RecoveryMetric, value: number | null | undefined) =>
  value == null ? 0 : Math.max(1, starts[metric].filter((start) => value >= start).length)
