// @vitest-environment node
import { readFile } from 'node:fs/promises'
import { renderToBuffer } from '@react-pdf/renderer'
import { expect, it } from 'vitest'
import type { TrainingPlan } from '../../api/contracts'
import { guideModel } from './model'
import { SessionGuide } from './SessionGuide'
import { registerGuideFonts } from './guideFonts'

async function assets() {
  const font = async (weight: string) =>
    `data:font/ttf;base64,${(await readFile(new URL(`../../assets/fonts/NotoSans-${weight}.ttf`, import.meta.url))).toString('base64')}`
  const photo = await readFile(
    new URL('../../../public/exercises/photos/incline-dumbbell-press-start.jpg', import.meta.url),
  )
  const image = `data:image/jpeg;base64,${photo.toString('base64')}`
  return {
    regularFont: await font('Regular'),
    boldFont: await font('Bold'),
    images: {
      '/exercises/photos/incline-dumbbell-press-start.jpg': image,
      '/exercises/photos/incline-dumbbell-press-end.jpg': image,
    },
  }
}
const plan = {
  title: 'Upper B',
  date: '2026-12-12',
  workoutType: 'UPPER_B',
  subtitle: 'Upper body',
  exercises: [{ name: 'Incline Dumbbell Press', setPrescription: '2-3 sets' }],
} as TrainingPlan

it('renders real bundled TTF fonts and photos into selectable PDF pages', async () => {
  const bundled = await assets()
  registerGuideFonts(bundled)
  const buffer = await renderToBuffer(<SessionGuide model={guideModel(plan)} assets={bundled} />)
  const source = buffer.toString('latin1')
  expect(source.startsWith('%PDF-')).toBe(true)
  expect(source.match(/\/Type \/Page\b/g)).toHaveLength(2)
  expect(source).toContain('/FontFile2')
  expect(source).toContain('/Subtype /Image')
  expect(source).toContain('/ToUnicode')
}, 15000)

it('flows long instructions and long exercise orders onto continuation pages', async () => {
  const bundled = await assets()
  registerGuideFonts(bundled)
  const longPlan = {
    ...plan,
    exercises: Array.from({ length: 12 }, () => ({
      ...plan.exercises[0]!,
      name: 'Unknown exercise',
      notes: 'A long instruction '.repeat(100),
    })),
  }
  const model = guideModel(longPlan)
  model.exercises.forEach((exercise) => {
    exercise.guidance = { muscles: [], setup: [], avoid: [], steps: ['Long form guidance '.repeat(100)] }
  })
  const buffer = await renderToBuffer(<SessionGuide model={model} assets={bundled} />)
  expect((buffer.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length).toBeGreaterThan(13)
}, 15000)

it('generates with built-in fonts when custom fonts are unavailable', async () => {
  const bundled = { regularFont: '', boldFont: '', images: {} }
  const buffer = await renderToBuffer(<SessionGuide model={guideModel(plan)} assets={bundled} fallback />)
  expect(buffer.toString('latin1')).toContain('/BaseFont /Helvetica')
  expect(buffer.toString('latin1').match(/\/Type \/Page\b/g)).toHaveLength(2)
})
