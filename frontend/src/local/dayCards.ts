import { energyLevels, type DashboardDay, type Energy } from '../api/contracts'
import { dateLabel, formatValue, minutesToHours, shiftDate, workoutType } from '../utils/format'
import {
  bottomStats,
  cardSize,
  copper,
  cream,
  gold,
  icons,
  margin,
  onGold,
  penFor,
  room,
  volumeStat,
  type Stat,
} from './pen'

export type DayCard = {
  date: string
  today: boolean
  workout: { name: string; facts: string } | null
  sleepMinutes: number | null
  steps: number | null
  energy: Energy | null
}
const label = (date: string) => dateLabel(date, { weekday: 'short', month: 'short', day: 'numeric' })
/** As the check-in says it, such as Very high. */
const energyName = (energy: Energy) => energy[0]! + energy.slice(1).toLowerCase().replace('_', ' ')
const hours = (minutes: number) => formatValue(minutesToHours(minutes))

/** One tile for each thing that was logged. The tiles share the height, so a day with less has larger ones. */
export function drawDay(canvas: HTMLCanvasElement, scale: number, sticker: boolean, card: DayCard) {
  const pen = penFor(canvas, scale)
  const { ctx, font, text, title, icon, box } = pen
  const colors = pen.surface('copper', label(card.date), sticker)
  title('My day', 92, 37, room, colors.strong)
  type Tile = {
    name: string
    value: string
    unit?: string
    facts?: string
    path?: string
    energy?: number
    main?: boolean
  }
  const { workout, sleepMinutes, steps, energy } = card
  const small: Tile[] = []
  if (sleepMinutes != null) small.push({ name: 'Sleep', value: hours(sleepMinutes), unit: 'h', path: icons.moon })
  if (steps != null) small.push({ name: 'Steps', value: formatValue(steps), path: icons.footprints })
  const rows: Tile[][] = [
    workout ? [{ name: 'Workout', value: workout.name, facts: workout.facts, path: icons.dumbbell, main: true }] : [],
    small,
    energy ? [{ name: 'Energy', value: energyName(energy), energy: energyLevels.indexOf(energy) }] : [],
  ].filter((row) => row.length > 0)
  const gap = 10
  const top = 112
  const height = (cardSize.height - margin - top - gap * (rows.length - 1)) / rows.length
  rows.forEach((row, index) => {
    const y = top + index * (height + gap)
    const width = (room - gap * (row.length - 1)) / row.length
    row.forEach((tile, column) => {
      const x = margin + column * (width + gap)
      const color = tile.main ? onGold : cream
      if (tile.main)
        pen.raised(14, () => box(x, y, width, height, 20, pen.gradient(y, y + height, '#f8bd92', '#e08f5c')))
      else
        pen.plainly(() => box(x, y, width, height, 20, sticker ? 'rgba(36, 21, 14, 0.8)' : 'rgba(255, 249, 238, 0.13)'))
      const draw = () => {
        font(12)
        text(tile.name, x + 14, y + 24, color)
        if (tile.path) icon(tile.path, x + width - 31, y + 11, 17, color)
        const bars = tile.energy == null ? 0 : 118
        font(12, 700)
        const unit = tile.unit ? ctx.measureText(tile.unit).width + 4 : 0
        const base = y + height - (tile.facts ? 32 : 17)
        const { end } = title(tile.value, base, 29, width - 28 - unit - bars, color, x + 14)
        font(12, 700)
        if (tile.unit) text(tile.unit, end + 4, base, color)
        font(12)
        if (tile.facts) text(pen.shorten(tile.facts, width - 28), x + 14, y + height - 14, color)
        if (tile.energy != null)
          for (let level = 0; level < 5; level++) {
            const tall = 14 + level * 7
            const at = x + width - 14 - 17 - (4 - level) * 22
            box(at, y + height - 14 - tall, 17, tall, 7, level <= tile.energy ? gold : 'rgba(255, 249, 238, 0.24)')
          }
      }
      // Text on a tile needs no shadow.
      pen.plainly(draw)
    })
  })
}

/** The steps of a day as a poster, with the rest of the day below. */
export function drawSteps(canvas: HTMLCanvasElement, scale: number, sticker: boolean, card: DayCard) {
  const pen = penFor(canvas, scale)
  const colors = pen.surface('copper', label(card.date), sticker, pen.discs)
  const { sleepMinutes, energy, workout } = card
  const rest: Stat[] = []
  if (sleepMinutes != null) rest.push(['Sleep', hours(sleepMinutes), ' h'])
  if (energy) rest.push(['Energy', energyName(energy)])
  if (workout) rest.push(['Workout', workout.name])
  const low = rest.length ? bottomStats - 24 : cardSize.height - 30
  pen.font(14)
  pen.text(card.today ? 'Today I walked' : 'I walked', margin, low - 112, colors.strong)
  pen.title(formatValue(card.steps), low - 34, 88, room + 4, colors.strong, margin - 4)
  pen.title(card.steps === 1 ? 'step' : 'steps', low, 25, room, colors.strong)
  if (rest.length) pen.stats(bottomStats, rest, colors)
}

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
