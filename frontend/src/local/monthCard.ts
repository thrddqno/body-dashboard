import type { TrainingDay } from '../api/contracts'
import { mainMuscles } from '../features/exercises/muscles'
import { bestOf, level, monthRange, totals, weekday } from '../features/training-year/squares'
import { dateLabel, formatValue, shiftDate } from '../utils/format'
import { cardColors, cardSize, serif, sans, pulse } from './card'

export type MonthCard = { month: string; days: TrainingDay[]; heat: Record<string, number> }

const { ink, muted, cream, paper, copper } = cardColors
const steps = {
  paper: ['#e3cdbd', '#dfae90', '#cb8160', '#ac5c3c', copper],
  // Over a photo, empty days stay visible without hiding it.
  photo: ['rgba(255, 249, 238, 0.28)', '#f3cdb0', '#e8a677', '#d9803f', '#b9501f'],
}

/** One square per day, a row per week. `sticker` leaves out the background, to place over a photo. */
export function drawMonth(canvas: HTMLCanvasElement, scale: number, card: MonthCard, sticker: boolean) {
  const { from, to } = monthRange(card.month)
  const rows = Math.ceil((weekday(from) + Number(to.slice(8))) / 7)
  const { width } = cardSize
  const gap = 6
  const square = (width - 40 - 6 * gap) / 7
  const gridTop = 116
  const gridEnd = gridTop + rows * (square + gap)
  const height = sticker ? gridEnd + 84 : cardSize.height
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  const [strong, quiet, shades] = sticker ? [cream, cream, steps.photo] : [ink, muted, steps.paper]
  if (sticker) {
    ctx.shadowColor = 'rgba(15, 10, 7, 0.55)'
    ctx.shadowBlur = 6 * scale
  } else {
    ctx.fillStyle = paper
    ctx.fillRect(0, 0, width, height)
  }
  const text = (
    value: string,
    x: number,
    y: number,
    size: number,
    family: string,
    color: string,
    align: CanvasTextAlign,
  ) => {
    ctx.font = `${size}px ${family}`
    ctx.fillStyle = color
    ctx.textAlign = align
    // A long total is squeezed rather than cut off.
    ctx.fillText(value, x, y, align === 'center' ? 2 * (width - 10 - x) : undefined)
  }
  ctx.save()
  ctx.translate(15, 13)
  ctx.scale(0.5, 0.5)
  ctx.lineWidth = 5
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.strokeStyle = sticker ? cream : copper
  ctx.stroke(new Path2D(pulse))
  ctx.restore()
  text(card.month.slice(0, 4), width - 20, 33, 13, sans, quiet, 'right')
  text(dateLabel(from, { month: 'long' }), 20, 78, 36, serif, strong, 'left')
  ;['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach((letter, index) =>
    text(letter, 20 + index * (square + gap) + square / 2, gridTop - 10, 11, sans, quiet, 'center'),
  )
  // A shadow under every square would look dirty.
  ctx.shadowColor = 'transparent'
  const best = bestOf(card.days, 'sets')
  const trained = new Map(card.days.map((day) => [day.date, day]))
  for (let date = from, index = weekday(from); date <= to; date = shiftDate(date, 1), index++) {
    ctx.fillStyle = shades[level(trained.get(date), best, 'sets')]!
    ctx.beginPath()
    ctx.roundRect(
      20 + (index % 7) * (square + gap),
      gridTop + Math.floor(index / 7) * (square + gap),
      square,
      square,
      6,
    )
    ctx.fill()
  }
  if (sticker) ctx.shadowColor = 'rgba(15, 10, 7, 0.55)'
  const sum = totals(card.days)
  const y = sticker ? gridEnd + 24 : 412
  ;[
    [sum.days === 1 ? 'Day' : 'Days', formatValue(sum.days)],
    ['Sets', formatValue(sum.sets)],
    ['Volume', `${formatValue(sum.volumeKg)} kg`],
  ].forEach(([label, value], index) => {
    const x = width / 2 + (index - 1) * 80
    text(label!, x, y, 11, sans, quiet, 'center')
    text(value!, x, y + 21, 19, serif, strong, 'center')
  })
  const muscles = mainMuscles(card.heat)
  if (muscles) text(`Mostly ${muscles.toLowerCase()}`, width / 2, y + 46, 12, sans, quiet, 'center')
}
