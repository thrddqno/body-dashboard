import { queryOptions, useQuery } from '@tanstack/react-query'
import { Bell, HeartPulse, RefreshCw, ShieldCheck, Smartphone, TriangleAlert } from 'lucide-react'
import { MoreHub } from '../pages/MorePage'
import { syncTime } from '../utils/format'
import { Phone } from './app'
import { healthQuery, phoneQuery, remindersQuery } from './phone'

const versionQuery = queryOptions({
  queryKey: ['phone', 'version'],
  queryFn: () => Phone.getVersion(),
  staleTime: Infinity,
})

/** More in the app: the shared hub plus what only a phone has. */
export function PhoneMore() {
  const phone = useQuery(phoneQuery).data
  const reminders = useQuery(remindersQuery).data
  const health = useQuery(healthQuery).data
  const version = useQuery(versionQuery).data
  const refused = phone?.attention.length ?? 0
  const on = reminders?.allowed && (reminders.WORKOUT.on || reminders.LOG.on)
  return (
    <MoreHub
      attention={
        refused
          ? {
              items: [
                {
                  kind: 'link',
                  to: '/settings/sync',
                  label: refused === 1 ? '1 change needs attention' : `${refused} changes need attention`,
                  detail: 'Choose which version to keep',
                  icon: TriangleAlert,
                  attention: true,
                },
              ],
            }
          : undefined
      }
      computer={{
        title: 'Your PC',
        items: [
          {
            kind: 'link',
            to: '/settings/sync',
            label: 'Sync',
            icon: RefreshCw,
            detail:
              phone &&
              (phone.waiting
                ? `${phone.waiting} ${phone.waiting === 1 ? 'change' : 'changes'} waiting to send`
                : phone.lastSync && `Synced ${syncTime(phone.lastSync)}`),
          },
        ],
      }}
      preferences={[
        {
          kind: 'link',
          to: '/settings/reminders',
          label: 'Reminders',
          icon: Bell,
          value: reminders && (on ? 'On' : 'Off'),
        },
      ]}
      privacy={{
        title: 'Privacy',
        items: [
          {
            kind: 'link',
            to: '/settings/health',
            label: 'Sleep and steps',
            icon: HeartPulse,
            value: health && (health.connected ? 'Connected' : 'Off'),
          },
          {
            kind: 'link',
            to: '/settings/privacy',
            label: 'Your data',
            detail: 'What leaves this phone',
            icon: ShieldCheck,
          },
        ],
      }}
      about={[{ kind: 'info', label: 'App version', icon: Smartphone, value: version?.version }]}
    />
  )
}
