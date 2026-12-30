import type { DashboardDay } from '../api/contracts'
import { dateLabel, formatValue, shiftDate, workoutType } from '../utils/format'
import { bottomStats, copper, cream, icons, margin, onGold, penFor, room, volumeStat, type Stat } from './pen'

export type WeekCard = {
  start: string
  current: boolean
  days: DashboardDay[]
  /** Sets on each date with training. */
  sets: Map<string, number>
  volumeKg: number
  workouts: number
  /** How many were planned, once the week is over. */
  planned: number | null
}
export const weekLabel = (start: string) => {
  const end = shiftDate(start, 6)
  const sameMonth = start.slice(0, 7) === end.slice(0, 7)
  return `${dateLabel(start, { month: 'short', day: 'numeric' })} – ${dateLabel(end, sameMonth ? { day: 'numeric' } : { month: 'short', day: 'numeric' })}`
}
export const setsOf = (card: WeekCard) => [...card.sets.values()].reduce((sum, sets) => sum + sets, 0)
const weekStats = (card: WeekCard): Stat[] => [
  ['Workouts', String(card.workouts), card.planned == null ? '' : ` of ${card.planned}`],
  ['Sets', formatValue(setsOf(card))],
  volumeStat(card.volumeKg),
]

/** A bar for each day, taller with more sets. */
export function drawWeekBars(canvas: HTMLCanvasElement, scale: number, sticker: boolean, card: WeekCard) {
  const pen = penFor(canvas, scale)
  const colors = pen.surface('copper', weekLabel(card.start), sticker)
  const { size } = pen.title(
    `${card.workouts} ${card.workouts === 1 ? 'workout' : 'workouts'}`,
    92,
    37,
    room,
    colors.strong,
  )
  pen.title(card.current ? 'this week' : 'in a week', 92 + size, 37, room, colors.strong)
  const best = Math.max(1, ...card.sets.values())
  const wide = 27
  const floor = 334
  card.days.forEach((day, index) => {
    const x = margin + (index * (room - wide)) / 6
    const sets = card.sets.get(day.date)
    const done = day.status === 'DONE'
    if (done) {
      const tall = 40 + ((sets ?? 0) / best) * 114
      const y = floor - tall
      pen.raised(9, () => pen.box(x, y, wide, tall, wide / 2, pen.gradient(y, floor, '#f8bd92', '#e08f5c')))
      pen.plainly(() => pen.icon(icons.check, x + 6, y + 8, 15, onGold, 3))
    } else
      pen.plainly(() =>
        pen.box(x, floor - 12, wide, 12, 6, sticker ? 'rgba(255, 249, 238, 0.5)' : 'rgba(255, 249, 238, 0.16)'),
      )
    pen.font(11)
    pen.text(dateLabel(day.date, { weekday: 'narrow' }), x + wide / 2, floor + 20, colors.strong, 'center')
  })
  pen.stats(bottomStats, weekStats(card), colors)
}

const notDone: Partial<Record<DashboardDay['status'], string>> = { REST: 'Rest', NO_PLAN: 'No workout' }

export function drawWeekDays(canvas: HTMLCanvasElement, scale: number, sticker: boolean, card: WeekCard) {
  const pen = penFor(canvas, scale)
  const { ctx, font, text } = pen
  const colors = pen.surface('paper', weekLabel(card.start), sticker)
  pen.title('My week', 92, 37, room, colors.strong)
  card.days.forEach((day, index) => {
    const y = 108 + index * 38
    const done = day.status === 'DONE'
    font(11.5)
    text(dateLabel(day.date, { weekday: 'short' }), margin, y + 23, colors.quiet)
    const name = notDone[day.status] ?? workoutType(day.workoutType ?? 'Workout')
    font(14, done ? 700 : 500)
    text(pen.shorten(name, room - 48 - 32), margin + 48, y + 24, done ? colors.strong : colors.quiet)
    if (done) {
      pen.box(margin + room - 24, y + 7, 24, 24, 9, copper)
      pen.icon(icons.check, margin + room - 19, y + 12, 14, cream, 3)
    }
    ctx.fillStyle = sticker ? colors.line : '#eadccf'
    ctx.fillRect(margin, y + 37, room, 1)
  })
  pen.stats(bottomStats, weekStats(card), colors)
}
