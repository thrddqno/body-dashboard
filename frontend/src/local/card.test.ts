import { describe, expect, it } from 'vitest'
import { cardSize, chooseSide, coverCard } from './card'

const face = (x: number, y: number) => ({ x, y, width: 0.2, height: 0.15 })
const portrait = (faces: ReturnType<typeof face>[]) => ({ box: coverCard(1080, 1920, faces), faces })
const side = (style: 'stats' | 'record' | 'list', ...faces: ReturnType<typeof face>[]) => {
  const photo = portrait(faces)
  return chooseSide(style, 6, photo.box, photo.faces)
}

describe('text position', () => {
  it('goes at the bottom without a face, or with one in the middle', () => {
    expect(side('stats')).toBe('bottom')
    expect(side('stats', face(0.4, 0.45))).toBe('bottom')
  })
  it('moves away from a face at the bottom', () => {
    expect(side('stats', face(0.4, 0.7))).toBe('top')
    expect(side('record', face(0.4, 0.65))).toBe('top')
    expect(side('list', face(0.4, 0.1))).toBe('bottom')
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
