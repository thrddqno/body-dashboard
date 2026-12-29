import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BellOff } from 'lucide-react'
import { ErrorState, Loading, PageHeader } from '../../components/shared'
import { SettingsList, type SettingsGroup } from '../../features/settings/SettingsList'
import { Phone, type ReminderKind } from '../app'
import { remindersQuery } from '../phone'

const kinds: { kind: ReminderKind; title: string; label: string }[] = [
  { kind: 'WORKOUT', title: 'Planned workout', label: 'Remind me to log it' },
  { kind: 'LOG', title: 'Daily log', label: 'Remind me when it’s missing' },
]

export function ReminderSettings() {
  const cache = useQueryClient()
  // Notifications are also allowed on Android's own screen, so look again on return.
  const reminders = useQuery({ ...remindersQuery, refetchOnWindowFocus: 'always' })
  const refresh = () => cache.invalidateQueries({ queryKey: remindersQuery.queryKey })
  const change = useMutation({
    mutationFn: (reminder: Parameters<typeof Phone.setReminder>[0]) => Phone.setReminder(reminder),
    onSettled: refresh,
  })
  const allow = useMutation({
    mutationFn: async () => {
      if (!(await Phone.allowReminders()).allowed)
        throw new Error('Notifications are blocked. Allow them for Body Dashboard in Android settings.')
    },
    onSettled: refresh,
  })
  const { data } = reminders
  const error = change.error ?? allow.error
  const blocked: SettingsGroup[] = [
    {
      items: [
        {
          kind: 'action',
          label: 'Allow notifications',
          detail: 'Android is not showing any from this app',
          icon: BellOff,
          attention: true,
          disabled: allow.isPending,
          onSelect: () => allow.mutate(),
        },
      ],
    },
  ]
  return (
    <>
      <PageHeader
        back="/more"
        context="Settings"
        title="Reminders"
        description="Once a day, and only when something is still missing."
      />
      {reminders.isError ? (
        <ErrorState error={reminders.error} retry={() => void reminders.refetch()} />
      ) : !data ? (
        <Loading label="Loading reminders" />
      ) : (
        <SettingsList
          groups={[
            ...(data.allowed ? [] : blocked),
            ...kinds.map(({ kind, title, label }): SettingsGroup => {
              const { on, time } = data[kind]
              return {
                title,
                items: [
                  {
                    kind: 'toggle',
                    label,
                    checked: on,
                    disabled: change.isPending,
                    onChange: (next) => change.mutate({ kind, on: next, time }),
                  },
                  {
                    kind: 'time',
                    label: 'Time',
                    value: time,
                    disabled: !on || change.isPending,
                    onChange: (next) => change.mutate({ kind, on: true, time: next }),
                  },
                ],
              }
            }),
          ]}
        />
      )}
      {error && (
        <p role="alert" className="field-error settings-note">
          {error.message}
        </p>
      )}
    </>
  )
}
