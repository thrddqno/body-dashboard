import { useQuery } from '@tanstack/react-query'
import { isApp } from '../api/client'
import { weekdays, type HabitTargets, type Weekday } from '../api/contracts'
import { queries } from '../api/queries'
import { ErrorState, Loading, PageHeader } from '../components/shared'
import { HabitTargetsForm } from '../features/settings/HabitTargetsForm'
import { SettingsList, type SettingsItem } from '../features/settings/SettingsList'
import { formatValue, localDate, recordDate, workoutType } from '../utils/format'
import { targetsOn, targetText } from '../utils/sleep'

/** Rows of the targets that apply now. Weekdays in a row with the same times share one. */
function targetRows(targets: HabitTargets | undefined): SettingsItem[] {
  const runs: { from: Weekday; to: Weekday; text: string }[] = []
  for (const day of weekdays) {
    const target = targets?.sleep[day]
    const text = target ? targetText(target) : 'Not set'
    const last = runs.at(-1)
    if (last?.text === text) last.to = day
    else runs.push({ from: day, to: day, text })
  }
  return [
    ...runs.map(({ from, to, text }) => ({
      kind: 'info' as const,
      label:
        runs.length === 1
          ? 'Bedtime and wake time'
          : from === to
            ? workoutType(from)
            : `${workoutType(from)} to ${workoutType(to)}`,
      value: text,
    })),
    { kind: 'info', label: 'Daily steps', value: targets?.dailySteps ? formatValue(targets.dailySteps) : 'Not set' },
  ]
}

/** The weight and calorie goals live in the server's private configuration. The sleep and step targets are set here. */
export function GoalsPage() {
  const dashboard = useQuery(queries.dashboard())
  const saved = useQuery(queries.habitTargets())
  const goal = dashboard.data?.body.goal
  const today = localDate()
  const targets = saved.data ?? []
  const next = targets.find((item) => item.startsOn > today)
  return (
    <>
      <PageHeader back="/you" title="Goals" />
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
              note: 'Weight and calorie goals are set on your PC, in the server’s private settings.',
            },
            {
              title: 'Sleep and steps',
              items: saved.isError
                ? []
                : [
                    ...targetRows(targetsOn(targets, today)),
                    ...(isApp || !saved.data
                      ? []
                      : [
                          {
                            kind: 'edit' as const,
                            label: 'Change targets',
                            title: 'Sleep and step targets',
                            form: (close: () => void) => (
                              <HabitTargetsForm targets={targets} today={today} close={close} />
                            ),
                          },
                        ]),
                  ],
              note: saved.isError ? (
                <ErrorState error={saved.error} retry={() => void saved.refetch()} />
              ) : (
                [
                  'Sleep targets go by the day you wake up.',
                  next && `New targets start ${recordDate(next.startsOn)}.`,
                  isApp && 'Change these on the website.',
                ]
                  .filter(Boolean)
                  .join(' ')
              ),
            },
          ]}
        />
      )}
    </>
  )
}
