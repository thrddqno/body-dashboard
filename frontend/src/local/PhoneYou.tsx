import { queryOptions, useQuery } from '@tanstack/react-query'
import { Smartphone, TriangleAlert } from 'lucide-react'
import { YouIndex } from '../pages/YouPage'
import { syncTime } from '../utils/format'
import { Phone } from './app'
import { healthQuery, phoneQuery, remindersQuery } from './phone'

const versionQuery = queryOptions({
  queryKey: ['phone', 'version'],
  queryFn: () => Phone.getVersion(),
  staleTime: Infinity,
})

/** You in the app: the shared index plus what only a phone knows. */
export function PhoneYou() {
  const phone = useQuery(phoneQuery).data
  const reminders = useQuery(remindersQuery).data
  const health = useQuery(healthQuery).data
  const version = useQuery(versionQuery).data
  const refused = phone?.attention.length ?? 0
  const on = reminders?.allowed && (reminders.WORKOUT.on || reminders.LOG.on)
  const synced = phone?.waiting
    ? `${phone.waiting} ${phone.waiting === 1 ? 'change' : 'changes'} waiting to send`
    : phone?.lastSync && `Synced ${syncTime(phone.lastSync)}`
  return (
    <YouIndex
      attention={
        refused
          ? {
              items: [
                {
                  kind: 'link',
                  to: '/you/data',
                  label: refused === 1 ? '1 change needs attention' : `${refused} changes need attention`,
                  detail: 'Choose which version to keep',
                  icon: TriangleAlert,
                  attention: true,
                },
              ],
            }
          : undefined
      }
      status={{
        '/you/health': health && { value: health.connected ? 'Connected' : 'Off' },
        '/you/reminders': reminders && { value: on ? 'On' : 'Off' },
        '/you/data': synced ? { detail: synced } : undefined,
      }}
      note="AI and assistants are set up on your PC."
      about={[{ kind: 'info', label: 'App version', icon: Smartphone, value: version?.version }]}
    />
  )
}
