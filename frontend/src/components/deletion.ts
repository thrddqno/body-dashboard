import { isApp } from '../api/client'
import type { Measurement } from '../api/contracts'
import { formatValue, recordDate } from '../utils/format'

/** What every deletion warns about. */
export const deletionWarning = `It also leaves your ${isApp ? 'PC' : 'phone'} at the next sync. This cannot be undone.`
/** A photo is only ever on the phone. */
export const workoutDeletionWarning = isApp
  ? `Its photo on this phone is deleted too. ${deletionWarning}`
  : 'It also leaves your phone at the next sync, with its photo. This cannot be undone.'

/** A measurement in words. */
export const measurementText = ({ date, weightKg, waistCm, bodyFatPercentage }: Measurement) =>
  [
    `${recordDate(date)}: ${formatValue(weightKg, 'kg')}`,
    waistCm != null && `waist ${formatValue(waistCm, 'cm')}`,
    bodyFatPercentage != null && `body fat ${formatValue(bodyFatPercentage, '%')}`,
  ]
    .filter(Boolean)
    .join(', ')
