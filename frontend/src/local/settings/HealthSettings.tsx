import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, HeartPulse } from 'lucide-react'
import { ErrorState, Loading, PageHeader } from '../../components/shared'
import { SettingsList, type SettingsItem } from '../../features/settings/SettingsList'
import { formatValue, minutesToHours, recordDate } from '../../utils/format'
import { nightText } from '../../utils/sleep'
import { autoSync, Phone } from '../app'
import { healthQuery } from '../phone'

const privacy =
  'Reads only your steps and sleep, and sends them only to your PC. It fills blank fields and never replaces what you typed.'

export function HealthSettings() {
  const cache = useQueryClient()
  // Access is also changed on Android's own screen, so look again on return.
  const health = useQuery({ ...healthQuery, refetchOnWindowFocus: 'always' })
  const connect = useMutation({
    mutationFn: () => Phone.connectHealth(),
    onSuccess: () => void autoSync(),
    onSettled: () => cache.invalidateQueries({ queryKey: healthQuery.queryKey }),
  })
  const open = useMutation({ mutationFn: () => Phone.openHealth() })
  const { data } = health
  const error = connect.error ?? open.error
  const latest = data?.days?.at(-1)
  const access: SettingsItem[] = []
  if (data?.connected)
    access.push({ kind: 'info', label: 'While the app is closed', value: data.background ? 'Allowed' : 'Not allowed' })
  if (data && !(data.connected && data.background))
    access.push({
      kind: 'action',
      label: data.connected ? 'Allow in the background' : 'Connect sleep and steps',
      detail: data.connected ? 'Needed to fill them in while the app is closed' : undefined,
      icon: HeartPulse,
      disabled: connect.isPending,
      onSelect: () => connect.mutate(),
    })
  if (data?.connected || connect.isError)
    access.push({
      kind: 'action',
      label: 'Open Health Connect',
      detail: 'Change or remove access',
      icon: ExternalLink,
      disabled: open.isPending,
      onSelect: () => open.mutate(),
    })
  return (
    <>
      <PageHeader
        back="/you"
        title="Sleep and steps"
        description="From Mi Fitness, through Android’s Health Connect."
      />
      {health.isError ? (
        <ErrorState error={health.error} retry={() => void health.refetch()} />
      ) : !data ? (
        <Loading label="Checking access" />
      ) : !data.supported ? (
        <SettingsList
          groups={[
            { items: [], note: 'This needs Android 14 or newer. You can still enter sleep and steps yourself.' },
          ]}
        />
      ) : (
        <SettingsList
          groups={[
            ...(data.connected
              ? [
                  {
                    title: latest ? `Latest, ${recordDate(latest.date)}` : 'Latest',
                    items: latest
                      ? [
                          { kind: 'info' as const, label: 'Steps', value: formatValue(latest.steps) },
                          {
                            kind: 'info' as const,
                            label: 'Sleep',
                            value: latest.sleepMinutes
                              ? `${minutesToHours(latest.sleepMinutes, 2)} h`
                              : formatValue(null),
                          },
                          {
                            kind: 'info' as const,
                            label: 'Sleep and wake time',
                            value: nightText({ ...latest, sleepMinutes: null }) ?? formatValue(null),
                          },
                        ]
                      : [],
                    note: latest
                      ? undefined
                      : 'Nothing from Mi Fitness in the past week. Turn on Health Connect in Mi Fitness, sync your band, and check that Health Connect lists Mi Fitness as a data source.',
                  },
                ]
              : []),
            { title: 'Access', items: access, note: privacy },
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
