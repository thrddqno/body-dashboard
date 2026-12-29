import { dateLabel, formatValue, workoutType } from '../utils/format'
import { back, bodyShape, front } from './muscles'
import type { SetRecord } from './rules'

export type Style = 'stats' | 'record' | 'list' | 'muscles' | 'plain'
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
  /** How much each muscle worked, from 0 to 1. */
  heat: Record<string, number>
}

// More work is darker, so it does not rely on telling colors apart.
const cool = [240, 190, 150]
const hot = [176, 62, 22]
const mix = (heat: number) => cool.map((from, i) => Math.round(from + (hot[i]! - from) * heat)).join(' ')

const listed = new Intl.ListFormat('en', { type: 'conjunction' })
/** The three hardest worked muscles, such as "Lats, biceps and triceps". */
export function mainMuscles(heat: Record<string, number>) {
  const names = Object.keys(heat).sort((a, b) => heat[b]! - heat[a]!)
  const text = listed.format(names.slice(0, 3).map((name) => name.toLowerCase())).replace(', and', ' and')
  return text.charAt(0).toUpperCase() + text.slice(1)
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

const blockHeight = (style: Style, exercises: number) =>
  ({ stats: 84, record: 127, muscles: 202, list: slipHeight(exercises), plain: 0 })[style]

/** Where the text block starts. It stays below the date at the top, and clear of the edge at the bottom. */
const blockTop = (style: Style, side: Side, exercises: number) => {
  const edge = style === 'list' ? 12 : side === 'top' ? 50 : 26
  return side === 'top' ? edge : cardSize.height - edge - blockHeight(style, exercises)
}

function textArea(style: Style, side: Side, exercises: number): [number, number] {
  const top = blockTop(style, side, exercises)
  return side === 'top' ? [0, top + blockHeight(style, exercises)] : [top, cardSize.height]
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
  /** Leaves out the photo, shading and date, to place over another picture. */
  sticker = false,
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
  const middle = width / 2
  const stats = (y: number, color: string, quiet: string) => {
    const { length } = card.records
    const items = [
      ['Volume', `${formatValue(Math.round(card.volumeKg))} kg`],
      ['Sets', String(card.sets)],
      length ? ['Records', String(length)] : ['Exercises', String(card.best.length)],
    ] as const
    items.forEach(([label, value], index) => {
      const x = middle + (index - 1) * 78
      font(11)
      text(label, x, y, quiet, 'center')
      font(19, serif)
      text(value, x, y + 21, color, 'center')
    })
  }

  if (style === 'plain') {
    ctx.fillStyle = paper
    ctx.fillRect(0, 0, width, height)
    header(copper, muted)
    rounded(middle - 46, 124, 92, 92, 32, green)
    icon(check, middle - 23, 147, 46, cream)
    title(workoutType(card.type), middle, 268, 46, width - 40, ink, 'center')
    font(14)
    const place = weekLabels[card.numberInWeek - 1]
    text(place ? `${place} workout this week` : `${card.numberInWeek} workouts this week`, middle, 292, muted, 'center')
    stats(400, ink, muted)
    return
  }

  if (sticker) ctx.clearRect(0, 0, width, height)
  else if (photo) ctx.drawImage(photo.image, photo.box.x, photo.box.y, photo.box.width, photo.box.height)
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
    const top = blockTop(style, side, card.best.length)
    ctx.save()
    // Separates it from a bright sky. Shadows ignore the drawing scale.
    ctx.shadowColor = shade(sticker ? 0 : 0.35)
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

  const lift = sticker ? 18 : 0
  const top = blockTop(style, side, card.best.length) - lift
  // The photo stays bright: a light shade behind the text, and a shadow on the text itself.
  if (!sticker) {
    if (side === 'top')
      fade(0, top + blockHeight(style, card.best.length) + 50, [
        [0, 0.55],
        [0.6, 0.4],
        [1, 0],
      ])
    else {
      fade(0, 70, [
        [0, 0.4],
        [1, 0],
      ])
      fade(top - 60, height, [
        [0, 0],
        [0.4, 0.4],
        [1, 0.6],
      ])
    }
  }
  ctx.shadowColor = shade(0.7)
  ctx.shadowBlur = 5 * scale
  if (sticker) logo(middle - 11, height - 20, cream)
  else header(cream)
  const quiet = 'rgba(255, 249, 238, 0.85)'

  if (style === 'stats') {
    title(workoutType(card.type), middle, top + 32, 38, width - 40, cream, 'center')
    stats(top + 58, cream, quiet)
    return
  }
  if (style === 'muscles') {
    title(workoutType(card.type), middle, top + 26, 30, width - 40, cream, 'center')
    font(12)
    text(shorten(mainMuscles(card.heat), width - 40), middle, top + 45, quiet, 'center')
    const size = 0.5
    const figure = (muscles: typeof front, x: number) => {
      // Both halves in one path, so no seam shows down the middle.
      const whole = (paths: string[]) => {
        const half = new Path2D(paths.join(''))
        const both = new Path2D(half)
        both.addPath(half, new DOMMatrix([-1, 0, 0, 1, 100, 0]))
        return both
      }
      ctx.save()
      ctx.translate(x, top + 54)
      ctx.scale(size, size)
      ctx.fillStyle = '#f7efe4'
      ctx.fill(whole(bodyShape))
      ctx.shadowColor = 'transparent'
      for (const [name, paths] of Object.entries(muscles)) {
        const heat = card.heat[name] ?? 0
        ctx.fillStyle = heat ? `rgb(${mix(heat)})` : '#ddd0c1'
        ctx.fill(whole(paths))
      }
      ctx.restore()
    }
    figure(front, middle - 36 - 50 * size)
    figure(back, middle + 36 - 50 * size)
    stats(top + 178, cream, quiet)
    return
  }
  const record = card.records[0]
  if (!record) return
  rounded(middle - 21, top, 42, 42, 15, gold)
  ctx.save()
  ctx.shadowColor = 'transparent'
  icon(trophy, middle - 10, top + 11, 20, '#1a1511')
  ctx.restore()
  title(setLabel(record), middle, top + 82, 42, width - 40, cream, 'center')
  font(15)
  text(shorten(record.name, width - 40), middle, top + 107, cream, 'center')
  font(11)
  text('New record', middle, top + 124, quiet, 'center')
}

/** Only the text area of a card, on a transparent background. */
export function drawSticker(canvas: HTMLCanvasElement, scale: number, style: Style, card: Card) {
  const whole = document.createElement('canvas')
  drawCard(whole, scale, style, 'bottom', card, null, true)
  // Leaves room above the text for its shadow.
  const from = (blockTop(style, 'bottom', card.best.length) - (style === 'list' ? 12 : 30)) * scale
  canvas.width = whole.width
  canvas.height = whole.height - from
  canvas.getContext('2d')!.drawImage(whole, 0, -from)
}
