import { formatValue } from '../utils/format'
import { across, overlap, platform, platforms, type Lifted } from './lifted'
import { cardSize, margin, penFor, room } from './pen'

export type LiftedCard = {
  lifted: Lifted
  volumeKg: number
  /** The date, week, month or year at the top. */
  label: string
  facts: string
}

// shortcut: a year of more than 12 jumbo jets still shows 12, add a heavier thing if that happens
const mostDrawn = 12

/** What the kg lifted weighs as much as, standing on platforms. */
export function drawLifted(
  canvas: HTMLCanvasElement,
  scale: number,
  sticker: boolean,
  { lifted, volumeKg, label, facts }: LiftedCard,
) {
  const pen = penFor(canvas, scale)
  const { ctx, font, text, title } = pen
  const colors = pen.surface('copper', label, sticker, () => pen.disc(240, 186, 150, '#b05a37', '#8f4226'))
  const { image } = lifted
  const aspect = image.naturalWidth / image.naturalHeight
  const [top, bottom] = [46, 284]
  const { rows, size } = platforms(Math.min(lifted.count, mostDrawn), aspect, room, bottom - top)

  // Each drawing is made once at its final size, and all of them together throw one shadow.
  const one = document.createElement('canvas')
  one.width = Math.ceil(size * scale)
  one.height = Math.ceil((size / aspect) * scale)
  one.getContext('2d')!.drawImage(image, 0, 0, one.width, one.height)
  const all = document.createElement('canvas')
  const herd = penFor(all, scale)
  rows.forEach((count, row) => {
    const width = size * across(count)
    const left = (cardSize.width - width) / 2
    const floor = bottom - (rows.length - 1 - row) * size * (1 / aspect + platform) - 0.055 * size
    herd.ctx.fillStyle = '#fdd9bb'
    herd.ctx.fillRect(left, floor - 0.02 * size, width, 0.04 * size)
    herd.ctx.fillStyle = '#96492b'
    herd.ctx.fillRect(left, floor + 0.02 * size, width, 0.035 * size)
    for (let i = count - 1; i >= 0; i--)
      herd.ctx.drawImage(one, left + (0.05 + overlap * i) * size, floor - size / aspect, size, size / aspect)
  })
  pen.raised(9, () => ctx.drawImage(all, 0, 0, cardSize.width, cardSize.height))

  font(14)
  text(`I lifted ${lifted.about}`, margin, 312, colors.strong)
  title(formatValue(lifted.count), 374, 74, room, colors.strong, margin - 3)
  title(lifted.name, 402, 25, room, colors.strong)
  pen.plainly(() => {
    ctx.fillStyle = colors.line
    ctx.fillRect(margin, 422, room, 1)
  })
  font(18, 800)
  const kg = `${formatValue(Math.round(volumeKg))} kg`
  text(kg, margin, 450, colors.strong)
  const left = room - ctx.measureText(kg).width - 12
  font(11)
  text(pen.shorten(facts, left), cardSize.width - margin, 450, colors.quiet, 'right')
}
