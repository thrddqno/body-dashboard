import type { DailyLog, DashboardDay, Workout } from '../api/contracts'
import { workoutFacts } from '../features/workouts/facts'
import { isRest } from '../features/workouts/rest'
import { dateLabel, durationText, formatValue, workoutType } from '../utils/format'
import { cardColors, cardSize, check, clearerSide, pulse, sans, serif, shade, type Box, type Side } from './card'

export type DayCard = {
  date: string
  title: string
  /** What the workout came to, or why there is none. */
  detail: string
  mark: 'done' | 'rest' | null
  /** Only what was recorded. */
  stats: { label: string; value: string }[]
  /** What was not recorded, so it is not on the card. */
  missing: string[]
}

/** The day's finished workouts. A rest day saved as a record is not one. */
export const finishedOn = (workouts: Workout[], date: string) =>
  workouts.filter((item) => item.date === date && item.status === 'COMPLETED' && !isRest(item.workoutType))

/**
 * Whose photo the day shows, and gets when one is taken: a finished workout's, or the day's own, named by its date. The
 * one that exists comes first, so changing the photo changes the one on screen.
 */
export function photoIdFor(date: string, done: Workout[], photos: Record<string, string>) {
  const ids = [...done.map((workout) => String(workout.id)), date]
  return ids.find((id) => photos[id]) ?? ids[0]!
}

function training(day: DashboardDay, done: Workout[]): Pick<DayCard, 'title' | 'detail' | 'mark'> {
  if (done.length) {
    const sum = (value: (workout: Workout) => number | null | undefined) =>
      done.reduce((total, workout) => total + (value(workout) ?? 0), 0)
    const facts = workoutFacts({
      ...done[0]!,
      sets: sum((item) => item.sets),
      volumeKg: sum((item) => item.volumeKg),
      newRecords: sum((item) => item.newRecords),
      // Part of the time would look like all of it.
      durationMinutes: done.every((item) => item.durationMinutes) ? sum((item) => item.durationMinutes) : null,
    })
    const names = [...new Set(done.map((item) => workoutType(item.workoutType)))]
    return { title: names.join(' + '), detail: facts.join(' · '), mark: 'done' }
  }
  if (day.status === 'REST') return { title: 'Rest day', detail: '', mark: 'rest' }
  const planned = day.workoutType && !isRest(day.workoutType) ? workoutType(day.workoutType) : null
  if (planned && day.status === 'TODAY') return { title: planned, detail: 'Planned for today', mark: null }
  if (planned && day.status === 'MISSED') return { title: planned, detail: 'Missed', mark: null }
  return { title: 'No workout', detail: '', mark: null }
}

export function dayCard(day: DashboardDay, log: DailyLog | null, done: Workout[]): DayCard {
  const all = [
    ['Steps', log?.steps != null && formatValue(log.steps)],
    ['Sleep', log?.sleepMinutes != null && (durationText(log.sleepMinutes) || '0 h')],
    ['Energy', log?.energy != null && workoutType(log.energy)],
    ['Calories eaten', log?.estimatedCalories != null && formatValue(log.estimatedCalories, 'kcal')],
  ] as const
  return {
    date: day.date,
    ...training(day, done),
    stats: all.flatMap(([label, value]) => (value === false ? [] : { label, value })),
    missing: all.flatMap(([label, value]) => (value === false ? label.toLowerCase() : [])),
  }
}

export type DayLook = Side | 'paper' | 'sticker'

const moon =
  'M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401'
const rowHeight = 46
const statsTop = ({ detail }: DayCard) => (detail ? 78 : 58)
const blockHeight = (card: DayCard) => statsTop(card) + Math.ceil(card.stats.length / 2) * rowHeight - 14
/** Below the date at the top, and clear of the edge at the bottom. */
const blockTop = (card: DayCard, side: Side) => (side === 'top' ? 50 : cardSize.height - 24 - blockHeight(card))

/** The side where the text covers less of the faces. */
export const daySide = (card: DayCard, photo: Box, faces: Box[]) =>
  clearerSide(
    (side) => {
      const top = blockTop(card, side)
      return side === 'top' ? [0, top + blockHeight(card)] : [top, cardSize.height]
    },
    photo,
    faces,
  )

/** `sticker` has no background, to place over another picture. Only `top` and `bottom` show the photo. */
export function drawDay(
  canvas: HTMLCanvasElement,
  scale: number,
  card: DayCard,
  look: DayLook,
  photo: { image: CanvasImageSource; box: Box } | null,
) {
  const { ink, muted, cream, paper, copper, green } = cardColors
  const { width } = cardSize
  const middle = width / 2
  const onPaper = look === 'paper'
  const sticker = look === 'sticker'
  const tall = blockHeight(card)
  const height = sticker ? tall + 64 : cardSize.height
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  const [strong, quiet] = onPaper ? [ink, muted] : [cream, 'rgba(255, 249, 238, 0.88)']

  /** Uses the largest size that fits. */
  const text = (
    value: string,
    x: number,
    y: number,
    size: number,
    family: string,
    color: string,
    max = width - 40,
    align: CanvasTextAlign = 'center',
  ) => {
    ctx.font = `${size}px ${family}`
    ctx.font = `${size * Math.min(1, max / ctx.measureText(value).width)}px ${family}`
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(value, x, y)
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
  const fade = (from: number, to: number, stops: [number, number][]) => {
    const gradient = ctx.createLinearGradient(0, from, 0, to)
    for (const [at, opacity] of stops) gradient.addColorStop(at, shade(opacity))
    ctx.fillStyle = gradient
    ctx.fillRect(0, from, width, to - from)
  }

  let top: number
  if (onPaper) {
    ctx.fillStyle = paper
    ctx.fillRect(0, 0, width, height)
    // The mark, title and figures sit in the middle as one group.
    const mark = card.mark ? 108 : 0
    top = 40 + (height - 40 - tall - mark) / 2 + mark
    if (card.mark) {
      ctx.fillStyle = card.mark === 'done' ? green : copper
      ctx.beginPath()
      ctx.roundRect(middle - 42, top - mark, 84, 84, 30)
      ctx.fill()
      icon(card.mark === 'done' ? check : moon, middle - 21, top - mark + 21, 42, cream)
    }
  } else if (sticker) {
    top = 14
  } else {
    top = blockTop(card, look)
    if (photo) ctx.drawImage(photo.image, photo.box.x, photo.box.y, photo.box.width, photo.box.height)
    if (look === 'top')
      fade(0, top + tall + 50, [
        [0, 0.6],
        [0.6, 0.45],
        [1, 0],
      ])
    else {
      fade(0, 70, [
        [0, 0.4],
        [1, 0],
      ])
      fade(top - 60, height, [
        [0, 0],
        [0.35, 0.45],
        [1, 0.65],
      ])
    }
  }
  if (!onPaper) {
    ctx.shadowColor = shade(0.7)
    ctx.shadowBlur = 5 * scale
  }

  const date = dateLabel(card.date, { weekday: 'short', month: 'short', day: 'numeric' })
  if (sticker) {
    icon(pulse, 15, height - 37, 32, cream, 5, 64)
    text(date, width - 20, height - 17, 13, sans, cream, width / 2, 'right')
  } else {
    icon(pulse, 15, 13, 32, onPaper ? copper : cream, 5, 64)
    text(date, width - 20, 33, 13, sans, quiet, width / 2, 'right')
  }
  text(card.title, middle, top + 30, 36, serif, strong)
  if (card.detail) text(card.detail, middle, top + 51, 12.5, sans, quiet)
  card.stats.forEach(({ label, value }, index) => {
    const alone = index === card.stats.length - 1 && index % 2 === 0
    const x = alone ? middle : middle + (index % 2 ? 58 : -58)
    const y = top + statsTop(card) + Math.floor(index / 2) * rowHeight
    text(label, x, y, 11, sans, quiet, 108)
    text(value, x, y + 21, 20, serif, strong, 108)
  })
}
