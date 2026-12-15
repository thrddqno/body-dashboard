import { pdf } from '@react-pdf/renderer'
import regularFont from '../../assets/fonts/NotoSans-Regular.ttf?inline'
import boldFont from '../../assets/fonts/NotoSans-Bold.ttf?inline'
import type { TrainingPlan } from '../../api/contracts'
import { guideModel } from './model'
import { SessionGuide } from './SessionGuide'
import { registerGuideFonts } from './guideFonts'

const bundledImages = import.meta.glob('/public/exercises/photos/*.jpg', {
  eager: true,
  query: '?inline',
  import: 'default',
}) as Record<string, string>
const assets = {
  regularFont,
  boldFont,
  images: Object.fromEntries(
    Object.entries(bundledImages).map(([path, source]) => [path.replace('/public', ''), source]),
  ),
}

export async function createGuide(plan: TrainingPlan) {
  const model = guideModel(plan)
  let blob: Blob
  try {
    registerGuideFonts(assets)
    blob = await pdf(<SessionGuide model={model} assets={assets} />).toBlob()
  } catch {
    // A broken custom font must not prevent downloading the guide.
    blob = await pdf(<SessionGuide model={model} assets={assets} fallback />).toBlob()
  }
  return { blob, filename: `todays-session-${model.slug}-${model.date}.pdf` }
}

export async function downloadGuide(plan: TrainingPlan) {
  const { blob, filename } = await createGuide(plan)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Give the browser time to start reading the Blob before releasing it.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
