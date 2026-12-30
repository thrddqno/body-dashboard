import { useQuery } from '@tanstack/react-query'
import { Camera, CloudOff, House, KeyRound, LayoutGrid, RefreshCw } from 'lucide-react'
import { ErrorState, Loading, PageHeader, Panel } from '../../components/shared'
import { SettingsList } from '../../features/settings/SettingsList'
import { timestamp } from '../../utils/format'
import { PairingForm } from '../Pairing'
import { phoneQuery, useSync } from '../phone'
import { AttentionItem } from './Attention'

/** What leaves this phone. */
const facts = [
  { label: 'Records', detail: 'Kept on this phone and sent only to your paired PC, encrypted.', icon: House },
  { label: 'Workout photos', detail: 'Stay on this phone. Uninstalling the app deletes them.', icon: Camera },
  { label: 'Google backups', detail: 'Turned off for this app.', icon: CloudOff },
  { label: 'Widgets', detail: 'Show what is logged, never the numbers.', icon: LayoutGrid },
]

export function DataSettings() {
  const phone = useQuery(phoneQuery)
  const sync = useSync()
  const { data } = phone
  return (
    <>
      <PageHeader back="/you" title="Data and sync" />
      {phone.isError ? (
        <ErrorState error={phone.error} retry={() => void phone.refetch()} />
      ) : !data ? (
        <Loading label="Loading sync" />
      ) : (
        <div className="page-stack">
          {data.attention.length > 0 && (
            <Panel title="Needs attention" subtitle="Changes from this phone that the server did not take">
              {data.attention.map((item) => (
                <AttentionItem key={item.op.id} item={item} />
              ))}
            </Panel>
          )}
          {sync.error && <ErrorState error={sync.error} retry={() => sync.mutate()} />}
          <SettingsList
            groups={[
              {
                items: [
                  { kind: 'info', label: 'Last synced', value: data.lastSync ? timestamp(data.lastSync) : 'Never' },
                  { kind: 'info', label: 'Waiting to send', value: data.waiting || 'Nothing' },
                  {
                    kind: 'action',
                    label: sync.isPending ? 'Syncing…' : 'Sync now',
                    icon: RefreshCw,
                    disabled: sync.isPending,
                    onSelect: () => sync.mutate(),
                  },
                ],
                note: 'Syncs by itself on your home Wi-Fi, also while the app is closed.',
              },
              {
                title: 'Connection',
                items: [
                  {
                    kind: 'edit',
                    label: 'Pair again',
                    detail: 'Only after a new token, certificate or PC address',
                    icon: KeyRound,
                    title: 'Pair with your PC',
                    form: (close) => <PairingForm onPaired={close} />,
                  },
                ],
              },
              { title: 'Your data', items: facts.map((fact) => ({ kind: 'info', value: null, ...fact })) },
            ]}
          />
        </div>
      )}
    </>
  )
}
