import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { ErrorState, Loading, PageHeader, Panel } from '../components/shared'
import { Button, Field } from '../components/ui'
import { matchSystemBars, Phone, phoneStore } from './app'
import { phoneQuery, useSync } from './phone'
import { readPairingCode } from './sync'

export function PairingForm({ onPaired }: { onPaired?: () => void }) {
  const sync = useSync()
  const [code, setCode] = useState('')
  const pair = useMutation({
    mutationFn: async () => {
      const server = readPairingCode(code)
      // A restored server may count time from before the last reply, so the next one is always accepted.
      await (await phoneStore()).setMeta({ ...server, generatedAt: '' })
      await sync.mutateAsync()
    },
    onSuccess: () => {
      setCode('')
      toast.success('Phone paired and synced.')
      // Reminders are on by default, and this is the first moment they make sense.
      void Phone.allowReminders()
      onPaired?.()
    },
  })
  return (
    <form
      className="form-stack"
      onSubmit={(event) => {
        event.preventDefault()
        pair.mutate()
      }}
    >
      <Field label="Pairing code" hint="Run deploy/pair-phone.sh on your PC to get it.">
        {(props) => (
          <textarea
            {...props}
            className="control"
            rows={4}
            value={code}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            onChange={(event) => setCode(event.target.value)}
          />
        )}
      </Field>
      {pair.error && (
        <p role="alert" className="field-error">
          {pair.error.message}
        </p>
      )}
      <div className="form-footer">
        <Button type="submit" variant="primary" disabled={pair.isPending || !code.trim()}>
          {pair.isPending ? 'Connecting…' : 'Pair and sync'}
        </Button>
      </div>
    </form>
  )
}

/** The first sync brings the training plan and goals, so nothing useful can be shown before it. */
export function PhoneGate({ theme, children }: { theme: 'light' | 'dark'; children: ReactNode }) {
  const phone = useQuery(phoneQuery)
  useEffect(() => void matchSystemBars(theme), [theme])
  if (phone.isPending) return <Loading label="Opening your journal" />
  if (phone.isError) return <ErrorState error={phone.error} retry={() => void phone.refetch()} />
  if (phone.data.lastSync) return children
  return (
    <>
      <PageHeader
        context="Set up"
        title="Pair with your PC"
        description="Do this once on your home Wi-Fi. After that, the app works offline."
      />
      <Panel title="Home server">
        <PairingForm />
      </Panel>
    </>
  )
}
