import { describe, expect, it } from 'vitest'
import { exerciseGuidance } from '../features/session-guide/exerciseGuidance'
import { chooseSide, coverCard } from './card'
import { back, front, mainMuscles, muscleHeat } from '../features/exercises/muscles'
import { cardSize } from './pen'

const face = (x: number, y: number) => ({ x, y, width: 0.2, height: 0.15 })
const portrait = (faces: ReturnType<typeof face>[]) => ({ box: coverCard(1080, 1920, faces), faces })
const side = (style: 'stats' | 'record', ...faces: ReturnType<typeof face>[]) => {
  const photo = portrait(faces)
  return chooseSide(style, photo.box, photo.faces)
}

describe('text position', () => {
  it('goes at the bottom without a face, or with one in the middle', () => {
    expect(side('stats')).toBe('bottom')
    expect(side('stats', face(0.4, 0.45))).toBe('bottom')
  })
  it('moves away from a face at the bottom', () => {
    expect(side('stats', face(0.4, 0.7))).toBe('top')
    expect(side('record', face(0.4, 0.65))).toBe('top')
    expect(side('stats', face(0.4, 0.1))).toBe('bottom')
  })
  it('counts every face in a group', () => {
    expect(side('stats', face(0.1, 0.8), face(0.4, 0.05), face(0.7, 0.05))).toBe('bottom')
  })
})

describe('photo crop', () => {
  it('always fills the card', () => {
    for (const [width, height] of [
      [1080, 1920],
      [4000, 3000],
      [1000, 3000],
    ] as const)
      for (const faces of [[], [face(0, 0.4)], [face(0.8, 0.4)]]) {
        const box = coverCard(width, height, faces)
        expect(box.x).toBeLessThanOrEqual(0)
        expect(box.y).toBeLessThanOrEqual(0)
        expect(box.x + box.width).toBeGreaterThanOrEqual(cardSize.width - 0.001)
        expect(box.y + box.height).toBeGreaterThanOrEqual(cardSize.height - 0.001)
      }
  })
  it('keeps a face at the edge of a wide photo in view', () => {
    const at = face(0.8, 0.4)
    const box = coverCard(4000, 3000, [at])
    expect(box.x + at.x * box.width).toBeGreaterThanOrEqual(0)
    expect(box.x + (at.x + at.width) * box.width).toBeLessThanOrEqual(cardSize.width)
  })
})

describe('muscle heatmap', () => {
  const exercise = (exerciseName: string, working: number, warmups = 0) => ({
    exerciseName,
    sets: Array.from({ length: working + warmups }, (_, i) => ({
      setNumber: i + 1,
      weightKg: 20,
      reps: 10,
      rir: 1,
      warmup: i >= working,
    })),
  })

  it('counts the main muscle fully, the others half, and leaves warm-ups out', () => {
    const { heat } = muscleHeat([exercise('Lat Pulldown', 4, 2), exercise('Hammer Curl', 1)])
    expect(heat).toEqual({ Lats: 1, Biceps: 0.75, Forearms: 0.125 })
  })
  it('names the hardest worked muscles', () => {
    expect(mainMuscles({ Forearms: 0.1, Lats: 1, Triceps: 0.5, Biceps: 0.8 })).toBe('Lats, biceps and triceps')
    expect(mainMuscles({ Quads: 1 })).toBe('Quads')
  })
  it('reports exercises the guide does not know', () => {
    expect(muscleHeat([exercise('Zercher Carry', 3)])).toEqual({ heat: {}, unknown: ['Zercher Carry'] })
  })
  it('can draw every muscle named in the guide', () => {
    for (const name of Object.keys(exerciseGuidance))
      for (const muscle of Object.keys(muscleHeat([exercise(name, 1)]).heat))
        expect({ ...front, ...back }, `${name}: ${muscle}`).toHaveProperty([muscle])
  })
})
