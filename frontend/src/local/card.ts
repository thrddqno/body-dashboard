import { dateLabel, formatValue, workoutType } from '../utils/format'
import type { SetRecord } from './rules'

export type Style = 'stats' | 'record' | 'list' | 'plain'
export type Side = 'top' | 'bottom'
export type Box = { x: number; y: number; width: number; height: number }
export type Card = {
  type: string
  date: string
  volumeKg: number
  sets: number
  /** The best set of each exercise. */
  best: SetRecord[]
  records: SetRecord[]
  numberInWeek: number
}

/** The layout is drawn in these units and enlarged to 1080 by 1920, the size of a story. */
export const cardSize = { width: 270, height: 480 }
export const cardScale = 4

// Shared images look the same whatever theme the app uses.
const ink = '#251f1a'
const muted = '#65594d'
const cream = '#fff9ee'
const paper = '#f2e0d3'
const copper = '#8b442a'
const gold = '#e0925f'
const green = '#416448'
const line = '#dfd6c9'
const serif = 'Georgia, "Noto Serif", serif'
const sans = 'system-ui, sans-serif'
const shade = (opacity: number) => `rgba(15, 10, 7, ${opacity})`

const trophy =
  'M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3M4 22h16M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1zM6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3'
const check = 'M20 6 9 17l-5-5'
const pulse = 'M10 32h12l6-18 10 36 6-18h10'

const listRows = 7
const rowHeight = 25

/** Fills the card with the photo, keeping faces inside when it is wider than the card. */
export function coverCard(width: number, height: number, faces: Box[]): Box {
  const scale = Math.max(cardSize.width / width, cardSize.height / height)
  const middle = faces.length ? faces.reduce((sum, face) => sum + face.x + face.width / 2, 0) / faces.length : 0.5
  const drawn = { width: width * scale, height: height * scale }
  const x = Math.min(0, Math.max(cardSize.width - drawn.width, cardSize.width / 2 - middle * drawn.width))
  return { x, y: (cardSize.height - drawn.height) / 2, ...drawn }
}

const slipHeight = (exercises: number) =>
  78 + rowHeight * Math.min(exercises, listRows) + (exercises > listRows ? 14 : 0)

/** Where each style puts its text, from top to bottom of the card. */
function textArea(style: Style, side: Side, exercises: number): [number, number] {
  const height = style === 'list' ? slipHeight(exercises) + 12 : style === 'record' ? 235 : side === 'top' ? 178 : 145
  return side === 'top' ? [0, height] : [cardSize.height - height, cardSize.height]
}

/** The side where the text covers less of the faces, or the bottom when it makes no difference. */
export function chooseSide(style: Style, exercises: number, photo: Box, faces: Box[]): Side {
  const covered = (side: Side) => {
    const [from, to] = textArea(style, side, exercises)
    return faces.reduce((sum, face) => {
      const top = photo.y + face.y * photo.height
      const bottom = top + face.height * photo.height
      return sum + Math.max(0, Math.min(bottom, to) - Math.max(top, from)) * face.width * photo.width
    }, 0)
  }
  return covered('top') < covered('bottom') ? 'top' : 'bottom'
}

export const setLabel = ({ weightKg, reps }: Pick<SetRecord, 'weightKg' | 'reps'>) =>
  weightKg ? `${formatValue(weightKg)} kg × ${reps}` : `${reps} ${reps === 1 ? 'rep' : 'reps'}`

const weekLabels = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh']

export function drawCard(
  canvas: HTMLCanvasElement,
  scale: number,
  style: Style,
  side: Side,
  card: Card,
  photo: { image: CanvasImageSource; box: Box } | null,
) {
  canvas.width = cardSize.width * scale
  canvas.height = cardSize.height * scale
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  const { width, height } = cardSize

  const font = (size: number, family = sans) => {
    ctx.font = `${size}px ${family}`
  }
  const text = (value: string, x: number, y: number, color: string, align: CanvasTextAlign = 'left') => {
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(value, x, y)
  }
  /** Uses the largest size that fits. */
  const title = (value: string, x: number, y: number, size: number, max: number, color: string, align?: 'center') => {
    font(size, serif)
    font(size * Math.min(1, max / ctx.measureText(value).width), serif)
    text(value, x, y, color, align)
  }
  const shorten = (value: string, max: number) => {
    let end = value.length
    while (end > 1 && ctx.measureText(end < value.length ? `${value.slice(0, end)}…` : value).width > max) end--
    return end < value.length ? `${value.slice(0, end).trimEnd()}…` : value
  }
  const icon = (path: string, x: number, y: number, size: number, color: string, stroke = 2, box = 24) => {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size / box, size / box)
    ctx.lineWidth = stroke
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.strokeStyle = color
    ctx.stroke(new Path2D(path))
    ctx.restore()
  }
  const rounded = (x: number, y: number, w: number, h: number, radius: number, color: string) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, radius)
    ctx.fill()
  }
  const fade = (from: number, to: number, stops: [number, number][]) => {
    const gradient = ctx.createLinearGradient(0, from, 0, to)
    for (const [at, opacity] of stops) gradient.addColorStop(at, shade(opacity))
    ctx.fillStyle = gradient
    ctx.fillRect(0, Math.min(from, to), width, Math.abs(to - from))
  }
  const logo = (x: number, y: number, color: string) => icon(pulse, x - 5, y - 16, 32, color, 5, 64)
  const header = (color: string, dateColor = color) => {
    logo(20, 29, color)
    font(13)
    text(dateLabel(card.date, { weekday: 'short', month: 'short', day: 'numeric' }), width - 20, 33, dateColor, 'right')
  }
  const stats = (y: number, color: string, rule: string) => {
    ctx.fillStyle = rule
    ctx.fillRect(20, y, width - 40, 1)
    const { length } = card.records
    const items = [
      [formatValue(Math.round(card.volumeKg)), 'kg lifted'],
      [String(card.sets), card.sets === 1 ? 'set' : 'sets'],
      length
        ? [String(length), length === 1 ? 'record' : 'records']
        : [String(card.best.length), card.best.length === 1 ? 'exercise' : 'exercises'],
    ] as const
    const widths = items.map(([value, label]) => {
      font(25, serif)
      const wide = ctx.measureText(value).width
      font(12)
      return Math.max(wide, ctx.measureText(label).width)
    })
    const gap = (width - 40 - widths.reduce((sum, item) => sum + item, 0)) / 2
    let x = 20
    items.forEach(([value, label], index) => {
      font(25, serif)
      text(value, x, y + 35, color)
      font(12)
      text(label, x, y + 55, color)
      x += widths[index]! + gap
    })
  }

  if (style === 'plain') {
    ctx.fillStyle = paper
    ctx.fillRect(0, 0, width, height)
    header(copper, muted)
    rounded(20, 124, 92, 92, 32, green)
    icon(check, 43, 147, 46, cream)
    title(workoutType(card.type), 20, 275, 46, width - 40, ink)
    font(14)
    const place = weekLabels[card.numberInWeek - 1]
    text(place ? `${place} workout this week` : `${card.numberInWeek} workouts this week`, 20, 298, muted)
    stats(401, ink, line)
    return
  }

  if (photo) ctx.drawImage(photo.image, photo.box.x, photo.box.y, photo.box.width, photo.box.height)
  else {
    const gradient = ctx.createLinearGradient(0, 0, width / 2, height)
    gradient.addColorStop(0, '#a9683f')
    gradient.addColorStop(0.5, '#6d412b')
    gradient.addColorStop(1, '#1d1511')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, width, height)
  }

  if (style === 'list') {
    const tall = slipHeight(card.best.length)
    const top = side === 'top' ? 12 : height - 12 - tall
    ctx.save()
    // Separates it from a bright sky. Shadows ignore the drawing scale.
    ctx.shadowColor = shade(0.35)
    ctx.shadowBlur = 16 * scale
    rounded(12, top, width - 24, tall, 18, '#fcf9f3')
    ctx.restore()
    title(workoutType(card.type), 26, top + 36, 26, 165, ink)
    logo(width - 48, top + 28, copper)
    let y = top + 46
    for (const set of card.best.slice(0, listRows)) {
      const record = card.records.some((item) => item.name === set.name)
      font(11.5)
      const label = setLabel(set)
      const room = width - 52 - ctx.measureText(label).width - 8 - (record ? 16 : 0)
      const name = shorten(set.name, room)
      text(name, 26, y + 16, ink)
      if (record) icon(trophy, 26 + ctx.measureText(name).width + 5, y + 7, 11, copper)
      text(label, width - 26, y + 16, ink, 'right')
      ctx.fillStyle = '#eee8de'
      ctx.fillRect(26, y + rowHeight - 1, width - 52, 1)
      y += rowHeight
    }
    font(10.5)
    const more = card.best.length - listRows
    if (more > 0) {
      text(`And ${more} more`, 26, y + 14, muted)
      y += 14
    }
    const total = `${card.sets} ${card.sets === 1 ? 'set' : 'sets'}, ${formatValue(Math.round(card.volumeKg))} kg in total.`
    text(`Best set of each. ${total}`, 26, y + 17, muted)
    return
  }

  if (side === 'top')
    fade(0, 265, [
      [0, 0.82],
      [0.65, 0.62],
      [1, 0],
    ])
  else {
    // Keeps the logo and date readable on a bright photo.
    fade(0, 80, [
      [0, 0.45],
      [1, 0],
    ])
    fade(style === 'record' ? 190 : 255, height, [
      [0, 0],
      [0.45, 0.68],
      [1, 0.9],
    ])
  }
  header(cream)

  if (style === 'stats') {
    const move = side === 'top' ? -286 : 0
    title(workoutType(card.type), 20, 378 + move, 46, width - 40, cream)
    stats(401 + move, cream, 'rgba(255, 249, 238, 0.4)')
    return
  }
  const record = card.records[0]
  if (!record) return
  const top = side === 'top' ? 46 : 258
  const middle = width / 2
  rounded(middle - 28, top, 56, 56, 20, gold)
  icon(trophy, middle - 13, top + 15, 26, '#1a1511')
  font(14)
  text('New record', middle, top + 78, cream, 'center')
  const heavy = record.weightKg > 0
  title(
    heavy ? `${formatValue(record.weightKg)} kg` : setLabel(record),
    middle,
    top + 126,
    52,
    width - 40,
    cream,
    'center',
  )
  if (heavy) {
    font(22, serif)
    text(`× ${setLabel({ weightKg: 0, reps: record.reps })}`, middle, top + 154, cream, 'center')
  }
  font(14)
  text(shorten(record.name, width - 40), middle, top + 180, cream, 'center')
}
