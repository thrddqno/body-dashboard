import { useQuery } from '@tanstack/react-query'
import { Navigate } from 'react-router-dom'
import { queries } from '../api/queries'
import { ErrorState, Loading, PageHeader } from '../components/shared'
import { SettingsList } from '../features/settings/SettingsList'
import { mobileMedia, useMedia } from '../hooks/useMedia'
import { formatValue, recordDate } from '../utils/format'

/** Read-only: the goals live in the server's private configuration. */
export function GoalsPage() {
  const mobile = useMedia(mobileMedia)
  const dashboard = useQuery(queries.dashboard())
  if (!mobile) return <Navigate to="/" replace />
  const goal = dashboard.data?.body.goal
  return (
    <>
      <PageHeader back="/more" context="Settings" title="Goals" />
      {dashboard.isError ? (
        <ErrorState error={dashboard.error} retry={() => void dashboard.refetch()} />
      ) : !goal ? (
        <Loading label="Loading goals" />
      ) : (
        <SettingsList
          groups={[
            {
              title: 'Weight',
              items: [
                {
                  kind: 'info',
                  label: 'Start',
                  detail: recordDate(goal.baselineDate),
                  value: formatValue(goal.baselineWeightKg, 'kg'),
                },
                { kind: 'info', label: 'Current target', value: formatValue(goal.stage1TargetKg, 'kg') },
                {
                  kind: 'info',
                  label: 'After that',
                  detail: 'To review when you get there',
                  value: `${formatValue(goal.stage2MinKg)} to ${formatValue(goal.stage2MaxKg, 'kg')}`,
                },
                {
                  kind: 'info',
                  label: 'Weekly loss',
                  value: `${formatValue(goal.minWeightLossKgPerWeek)} to ${formatValue(goal.maxWeightLossKgPerWeek, 'kg')}`,
                },
              ],
            },
            {
              title: 'Calories',
              items: [
                { kind: 'info', label: 'Daily target', value: formatValue(goal.calorieTargetKcal, 'kcal') },
                {
                  kind: 'info',
                  label: 'Maintenance',
                  detail: 'Estimate',
                  value: `${formatValue(goal.estimatedMaintenanceMinKcal)} to ${formatValue(goal.estimatedMaintenanceMaxKcal, 'kcal')}`,
                },
              ],
              note: 'Goals are set on your PC, in the server’s private settings.',
            },
          ]}
        />
      )}
    </>
  )
}
