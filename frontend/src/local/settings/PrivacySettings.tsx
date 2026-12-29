import { Camera, CloudOff, House, LayoutGrid } from 'lucide-react'
import { PageHeader } from '../../components/shared'
import { SettingsList } from '../../features/settings/SettingsList'

const facts = [
  { label: 'Records', detail: 'Kept on this phone and sent only to your paired PC, encrypted.', icon: House },
  { label: 'Workout photos', detail: 'Stay on this phone. Uninstalling the app deletes them.', icon: Camera },
  { label: 'Google backups', detail: 'Turned off for this app.', icon: CloudOff },
  { label: 'Widgets', detail: 'Show what is logged, never the numbers.', icon: LayoutGrid },
]

export function PrivacySettings() {
  return (
    <>
      <PageHeader back="/more" context="Settings" title="Your data" />
      <SettingsList groups={[{ items: facts.map((fact) => ({ kind: 'info', value: null, ...fact })) }]} />
    </>
  )
}
