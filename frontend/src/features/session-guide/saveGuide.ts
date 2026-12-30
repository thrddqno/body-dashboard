import { toast } from 'sonner'
import type { TrainingPlan } from '../../api/contracts'

export async function saveGuide(plan: TrainingPlan) {
  const id = toast.loading('Preparing the guide…')
  try {
    const { downloadGuide } = await import('./exportGuide')
    await downloadGuide(plan)
    toast.success('Workout guide downloaded.', { id })
  } catch {
    toast.error('Could not prepare the workout guide.', {
      id,
      action: { label: 'Retry', onClick: () => void saveGuide(plan) },
    })
  }
}
