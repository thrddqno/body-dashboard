import { Download, LoaderCircle } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import type { TrainingPlan } from '../../api/contracts'
import { Button } from '../../components/ui'
import { isRest } from '../workouts/rest'

export function DownloadGuide({ plan }: { plan: TrainingPlan }) {
  const [pending, setPending] = useState(false)
  const lock = useRef(false)
  async function download() {
    if (lock.current) return
    lock.current = true
    setPending(true)
    try {
      const { downloadGuide } = await import('./exportGuide')
      await downloadGuide(plan)
      toast.success('Session guide downloaded.')
    } catch {
      toast.error('Could not prepare the session guide.', {
        action: { label: 'Retry', onClick: () => void download() },
      })
    } finally {
      lock.current = false
      setPending(false)
    }
  }
  if (isRest(plan.workoutType) || !plan.exercises.length) return null
  return (
    <Button
      className="guide-button"
      disabled={pending}
      aria-label="Download session guide (PDF)"
      onClick={() => void download()}
      aria-busy={pending}
    >
      {pending ? <LoaderCircle className="guide-spinner" size={16} /> : <Download size={16} />}
      {pending ? 'Preparing...' : 'Download guide'}
    </Button>
  )
}
