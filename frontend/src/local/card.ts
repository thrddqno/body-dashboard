import { dateLabel, durationText, formatValue, workoutType } from '../utils/format'
import { back, bodyShape, front, mainMuscles } from '../features/exercises/muscles'
import type { Lifted } from './lifted'
import { drawLifted } from './liftedCard'
import {
  bottomStats,
  cardSize,
  copper,
  cream,
  creamLine,
  gold,
  icons,
  ink,
  margin,
  muted,
  onGold,
  paper,
  penFor,
  quietCream,
  room,
  shade,
  statsHeight,
  volumeStat,
  type Stat,
} from './pen'
import type { SetRecord } from './rules'

export type Style = 'stats' | 'record' | 'list' | 'muscles' | 'lifted' | 'plain'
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
  durationMinutes?: number | null
  numberInWeek: number
  /** How much each muscle worked, from 0 to 1. */
  heat: Record<string, number>
  lifted: Lifted | null
}

// More work stands out more from the body, so it does not rely on telling colors apart.
const bodies = {
  copper: { shape: '#5a3524', idle: '#6d422e', from: [190, 110, 72], to: [255, 196, 150] },
  photo: { shape: '#f7efe4', idle: '#ddd0c1', from: [240, 190, 150], to: [176, 62, 22] },
}
const mix = (from: number[], to: number[], heat: number) =>
  `rgb(${from.map((value, i) => Math.round(value + (to[i]! - value) * heat)).join(' ')})`

const listRows = 7
const rowHeight = 32

/** Fills the card with the photo, keeping faces inside when it is wider than the card. */
export function coverCard(width: number, height: number, faces: Box[]): Box {
  const scale = Math.max(cardSize.width / width, cardSize.height / height)
  const middle = faces.length ? faces.reduce((sum, face) => sum + face.x + face.width / 2, 0) / faces.length : 0.5
  const drawn = { width: width * scale, height: height * scale }
  const x = Math.min(0, Math.max(cardSize.width - drawn.width, cardSize.width / 2 - middle * drawn.width))
  return { x, y: (cardSize.height - drawn.height) / 2, ...drawn }
}

/** The styles that show the photo, where the text can go at the top. */
export type PhotoStyle = 'stats' | 'record'
export const usesPhoto = (style: Style): style is PhotoStyle => style === 'stats' || style === 'record'

const blockHeight = { stats: 108, record: 138 }
/** Where the text block starts. It stays below the date at the top. */
const blockTop = (style: PhotoStyle, side: Side) =>
  side === 'top' ? 50 : cardSize.height - margin - blockHeight[style]

const slipHeight = (exercises: number) => 62 + rowHeight * Math.min(exercises, listRows) + 32 + statsHeight + 16

/** The side where the text covers less of the faces, or the bottom when it makes no difference. */
export function chooseSide(style: PhotoStyle, photo: Box, faces: Box[]): Side {
  const covered = (side: Side) => {
    const from = side === 'top' ? 0 : blockTop(style, side)
    const to = side === 'top' ? blockTop(style, side) + blockHeight[style] : cardSize.height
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

const shortDay = (date: string) => dateLabel(date, { weekday: 'short', month: 'short', day: 'numeric' })

const weekLabels = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh']

export function drawCard(
  canvas: HTMLCanvasElement,
  scale: number,
  style: Style,
  side: Side,
  card: Card,
  photo: { image: CanvasImageSource; box: Box } | null,
  /** Leaves out the background and date, to place over another picture. */
  sticker = false,
) {
  if (style === 'lifted') {
    const { lifted, volumeKg, sets, date } = card
    if (lifted)
      drawLifted(canvas, scale, sticker, {
        lifted,
        volumeKg,
        label: shortDay(date),
        facts: `${workoutType(card.type)} · ${sets} ${sets === 1 ? 'set' : 'sets'}`,
      })
    return
  }
  const pen = penFor(canvas, scale)
  const { ctx, font, text, title, shorten, icon, plainly, box, logo, copperBackground } = pen
  const { width, height } = cardSize
  const right = width - margin
  const header = (color: string, dateColor = color) => pen.header(shortDay(card.date), color, dateColor)
  const softShadow = () => pen.softShadow(sticker ? 0.7 : 0.45)
  const fade = (from: number, to: number, stops: [number, number][]) => {
    const gradient = ctx.createLinearGradient(0, from, 0, to)
    for (const [at, opacity] of stops) gradient.addColorStop(at, shade(opacity))
    ctx.fillStyle = gradient
    ctx.fillRect(0, from, width, to - from)
  }
  /** The same three numbers under a line on every card. */
  const stats = (top: number, accent: string, quiet: string, line: string) => {
    const time: Stat = card.durationMinutes
      ? card.durationMinutes < 100
        ? ['Time', String(card.durationMinutes), ' min']
        : ['Time', durationText(card.durationMinutes)]
      : ['Exercises', String(card.best.length)]
    pen.stats(
      top,
      [volumeStat(card.volumeKg), ['Sets', String(card.sets)], time],
      { strong: accent, accent, quiet, line },
      [0, 0.43, 0.68],
    )
  }
  const name = workoutType(card.type)

  if (style === 'plain') {
    copperBackground()
    pen.discs()
    header(cream)
    // A name of several words takes two lines.
    const words = name.split(' ')
    const half = Math.ceil(words.length / 2)
    const lines = [words.slice(0, half).join(' '), words.slice(half).join(' ')].filter(Boolean)
    const first = bottomStats - 26 - (lines.length - 1) * 60
    lines.forEach((part, index) => title(part, first + index * 60, 62, room, cream))
    font(14)
    const place = weekLabels[card.numberInWeek - 1]
    text(place ? `${place} workout this week` : `${card.numberInWeek} workouts this week`, margin, first - 58, cream)
    stats(bottomStats, cream, quietCream, creamLine)
    return
  }

  if (style === 'list') {
    const tall = slipHeight(card.best.length)
    const top = sticker ? height - 12 - tall : 48
    if (sticker) {
      box(6, top, width - 12, tall, 22, paper)
      logo(right - 18, top + 32, copper)
    } else {
      ctx.fillStyle = paper
      ctx.fillRect(0, 0, width, height)
      header(copper, ink)
    }
    title(name, top + 46, 40, room - (sticker ? 30 : 0), ink)
    let y = top + 58
    for (const set of card.best.slice(0, listRows)) {
      const record = card.records.some((item) => item.name === set.name)
      font(11.5, 700)
      const label = setLabel(set)
      text(label, right, y + 20, ink, 'right')
      const space = room - ctx.measureText(label).width - 8 - (record ? 16 : 0)
      font(11.5, 500)
      const exercise = shorten(set.name, space)
      text(exercise, margin, y + 20, ink)
      if (record) icon(icons.trophy, margin + ctx.measureText(exercise).width + 5, y + 11, 11, copper)
      ctx.fillStyle = '#eadccf'
      ctx.fillRect(margin, y + rowHeight - 1, room, 1)
      y += rowHeight
    }
    font(10.5, 500)
    const more = card.best.length - listRows
    text(more > 0 ? `And ${more} more. Best set of each.` : 'Best set of each', margin, y + 17, muted)
    stats(sticker ? y + 36 : bottomStats, copper, muted, '#e4d0bf')
    return
  }

  if (sticker) ctx.clearRect(0, 0, width, height)
  else if (style === 'muscles' || !photo) copperBackground()
  else ctx.drawImage(photo.image, photo.box.x, photo.box.y, photo.box.width, photo.box.height)

  if (style === 'muscles') {
    if (sticker) softShadow()
    else header(cream)
    title(name, 92, 42, room - (sticker ? 30 : 0), cream)
    if (sticker) logo(right - 18, 86, cream)
    font(14)
    text(shorten(mainMuscles(card.heat), room), margin, 114, quietCream)
    const colors = sticker ? bodies.photo : bodies.copper
    const size = 1.12
    const figure = (muscles: typeof front, x: number) => {
      // Both halves in one path, so no seam shows down the middle.
      const whole = (paths: string[]) => {
        const half = new Path2D(paths.join(''))
        const both = new Path2D(half)
        both.addPath(half, new DOMMatrix([-1, 0, 0, 1, 100, 0]))
        return both
      }
      ctx.save()
      ctx.translate(x - 50 * size, 142)
      ctx.scale(size, size)
      ctx.fillStyle = colors.shape
      ctx.fill(whole(bodyShape))
      ctx.shadowColor = 'transparent'
      for (const [muscle, paths] of Object.entries(muscles)) {
        const heat = card.heat[muscle] ?? 0
        ctx.fillStyle = heat ? mix(colors.from, colors.to, heat) : colors.idle
        ctx.fill(whole(paths))
      }
      ctx.restore()
    }
    figure(front, width / 2 - 60)
    figure(back, width / 2 + 60)
    stats(bottomStats, cream, quietCream, creamLine)
    return
  }

  const top = blockTop(style, side)
  // The photo stays bright: shade only behind the text, and a shadow on the text itself.
  if (photo && !sticker) {
    if (side === 'top')
      fade(0, top + blockHeight[style] + 60, [
        [0, 0.7],
        [0.75, 0.6],
        [1, 0],
      ])
    else {
      fade(0, 80, [
        [0, 0.42],
        [1, 0],
      ])
      fade(top - 80, height, [
        [0, 0],
        [0.45, 0.6],
        [1, 0.85],
      ])
    }
  }
  if (photo || sticker) softShadow()
  if (sticker) logo(right - 18, top + (style === 'stats' ? 28 : 16), cream)
  else header(cream)

  if (style === 'stats') {
    title(name, top + 36, 42, room - (sticker ? 30 : 0), cream)
    stats(top + blockHeight.stats - statsHeight, cream, quietCream, creamLine)
    return
  }
  const record = card.records[0]
  if (!record) return
  font(11.5, 700)
  const pill = ctx.measureText('New record').width + 38
  plainly(() => {
    box(margin, top, pill, 25, 12.5, gold)
    icon(icons.trophy, margin + 10, top + 6, 13, onGold, 2.2)
    text('New record', margin + 27, top + 16.5, onGold)
  })
  const value = record.weightKg ? formatValue(record.weightKg) : String(record.reps)
  const reps = `${record.reps} ${record.reps === 1 ? 'rep' : 'reps'}`
  const unit = record.weightKg ? 'kg' : reps.split(' ')[1]!
  font(26, 800)
  const unitWidth = ctx.measureText(unit).width + 8
  const { end } = title(value, top + 107, 96, room - unitWidth, cream)
  font(26, 800)
  text(unit, end + 8, top + 107, cream)
  font(14)
  const suffix = record.weightKg ? ` for ${reps}` : ''
  text(shorten(record.name, room - ctx.measureText(suffix).width) + suffix, margin, top + 132, cream)
}

/** Only the text area of a card, on a transparent background. */
export function drawSticker(canvas: HTMLCanvasElement, scale: number, style: Exclude<Style, 'plain'>, card: Card) {
  const whole = document.createElement('canvas')
  drawCard(whole, scale, style, 'bottom', card, null, true)
  // Leaves room above the text for its shadow.
  const top =
    style === 'list'
      ? cardSize.height - 24 - slipHeight(card.best.length)
      : style === 'muscles' || style === 'lifted'
        ? 40
        : blockTop(style, 'bottom') - 16
  const from = Math.max(0, top) * scale
  canvas.width = whole.width
  canvas.height = whole.height - from
  canvas.getContext('2d')!.drawImage(whole, 0, -from)
}
