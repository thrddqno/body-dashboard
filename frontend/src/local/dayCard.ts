import { energyLevels, type DailyLog, type DashboardDay, type Energy, type Workout } from '../api/contracts'
import { workoutFacts } from '../features/workouts/facts'
import { isRest } from '../features/workouts/rest'
import { dateLabel, durationText, formatValue, localDate, minutesToHours, workoutType } from '../utils/format'
import { clearerSide, type Box, type Side } from './card'
import {
  bottomStats,
  cardSize,
  copper,
  cream,
  gold,
  green,
  icons,
  margin,
  onGold,
  penFor,
  room,
  type Stat,
} from './pen'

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

/** As the check-in says it, such as Very high. */
const energyName = (energy: Energy) => energy[0]! + energy.slice(1).toLowerCase().replace('_', ' ')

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
  if (planned && day.movedTo)
    return { title: planned, detail: `Moved to ${dateLabel(day.movedTo, { weekday: 'long' })}`, mark: null }
  if (planned && day.status === 'MISSED') return { title: planned, detail: 'Missed', mark: null }
  return { title: 'No workout', detail: '', mark: null }
}

export function dayCard(day: DashboardDay, log: DailyLog | null, done: Workout[]): DayCard {
  const all = [
    ['Steps', log?.steps != null && formatValue(log.steps)],
    ['Sleep', log?.sleepMinutes != null && (durationText(log.sleepMinutes) || '0 h')],
    ['Energy', log?.energy != null && energyName(log.energy)],
    ['Calories eaten', log?.estimatedCalories != null && formatValue(log.estimatedCalories, 'kcal')],
  ] as const
  return {
    date: day.date,
    ...training(day, done),
    stats: all.flatMap(([label, value]) => (value === false ? [] : { label, value })),
    missing: all.flatMap(([label, value]) => (value === false ? label.toLowerCase() : [])),
  }
}

const label = (date: string) => dateLabel(date, { weekday: 'short', month: 'short', day: 'numeric' })
const hours = (minutes: number) => formatValue(minutesToHours(minutes))

const rowHeight = 58
const statsTop = ({ detail }: DayCard) => (detail ? 72 : 52)
const blockHeight = (card: DayCard) => statsTop(card) + Math.ceil(card.stats.length / 2) * rowHeight - 9
/** Below the date at the top, and clear of the edge at the bottom. */
const blockTop = (card: DayCard, side: Side) => (side === 'top' ? 50 : cardSize.height - margin - blockHeight(card))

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

/** Everything recorded as text: over the photo, or on paper without one. */
export function drawDay(
  canvas: HTMLCanvasElement,
  scale: number,
  sticker: boolean,
  card: DayCard,
  side: Side,
  photo: { image: CanvasImageSource; box: Box } | null,
) {
  const pen = penFor(canvas, scale)
  const tall = blockHeight(card)
  let top = blockTop(card, sticker ? 'bottom' : side)
  let colors
  if (photo && !sticker) {
    pen.ctx.drawImage(photo.image, photo.box.x, photo.box.y, photo.box.width, photo.box.height)
    pen.shadeFor(side, top, tall)
    pen.softShadow(0.45)
    colors = pen.surface('photo', label(card.date), sticker)
  } else {
    colors = pen.surface(sticker ? 'copper' : 'paper', label(card.date), sticker)
    if (!sticker) {
      // The mark, title and figures sit in the middle as one group.
      const mark = card.mark ? 108 : 0
      top = 40 + (cardSize.height - 40 - tall - mark) / 2 + mark
      if (card.mark) {
        pen.box(margin, top - mark, 84, 84, 30, card.mark === 'done' ? green : copper)
        pen.icon(card.mark === 'done' ? icons.check : icons.moon, margin + 21, top - mark + 21, 42, cream)
      }
    }
  }
  pen.title(card.title, top + 34, 40, room, colors.strong)
  if (card.detail) pen.title(card.detail, top + 55, 12.5, room, colors.quiet, margin, 600)
  for (let i = 0; i < card.stats.length; i += 2) {
    const row = card.stats.slice(i, i + 2).map(({ label: name, value }): Stat => [name, value])
    pen.stats(top + statsTop(card) + (i / 2) * rowHeight, row, colors, [0, 0.52])
  }
}

/** One tile for each thing that was recorded. The tiles share the height, so a day with less has larger ones. */
export function drawTiles(
  canvas: HTMLCanvasElement,
  scale: number,
  sticker: boolean,
  card: DayCard,
  log: DailyLog | null,
) {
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
  const { sleepMinutes, steps, energy, estimatedCalories } = log ?? {}
  const small: Tile[] = []
  if (sleepMinutes != null) small.push({ name: 'Sleep', value: hours(sleepMinutes), unit: 'h', path: icons.moon })
  if (steps != null) small.push({ name: 'Steps', value: formatValue(steps), path: icons.footprints })
  const last: Tile[] = []
  if (energy) last.push({ name: 'Energy', value: energyName(energy), energy: energyLevels.indexOf(energy) })
  if (estimatedCalories != null)
    last.push({ name: 'Eaten', value: formatValue(estimatedCalories), unit: 'kcal', path: icons.flame })
  const rows: Tile[][] = [
    // Only what happened: a missed or planned workout is not shown as one.
    card.mark
      ? [
          {
            name: card.mark === 'done' ? 'Workout' : 'Training',
            value: card.title,
            facts: card.detail,
            path: icons.dumbbell,
            main: true,
          },
        ]
      : [],
    small,
    last,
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
        // Beside another tile the bars are small and at the top.
        const wide = row.length === 1
        const bars = tile.energy == null || !wide ? 0 : 118
        font(12, 700)
        const unit = tile.unit ? ctx.measureText(tile.unit).width + 4 : 0
        const base = y + height - (tile.facts ? 32 : 17)
        const { end } = title(tile.value, base, 29, width - 28 - unit - bars, color, x + 14)
        font(12, 700)
        if (tile.unit) text(tile.unit, end + 4, base, color)
        if (tile.facts) title(tile.facts, y + height - 14, 12, width - 28, color, x + 14, 600)
        if (tile.energy != null)
          for (let level = 0; level < 5; level++) {
            const [thick, step, tall] = wide ? [17, 22, 14 + level * 7] : [5, 7, 5 + level * 3]
            const at = x + width - 14 - thick - (4 - level) * step
            const floor = wide ? y + height - 14 : y + 29
            const color = level <= tile.energy ? gold : 'rgba(255, 249, 238, 0.24)'
            box(at, floor - tall, thick, tall, thick * 0.4, color)
          }
      }
      // Text on a tile needs no shadow.
      pen.plainly(draw)
    })
  })
}

/** The steps of a day as a poster, with the rest of the day below. */
export function drawSteps(canvas: HTMLCanvasElement, scale: number, sticker: boolean, card: DayCard, log: DailyLog) {
  const pen = penFor(canvas, scale)
  const colors = pen.surface('copper', label(card.date), sticker, pen.discs)
  const { sleepMinutes, energy, steps } = log
  const rest: Stat[] = []
  if (sleepMinutes != null) rest.push(['Sleep', hours(sleepMinutes), ' h'])
  if (energy) rest.push(['Energy', energyName(energy)])
  if (card.mark === 'done') rest.push(['Workout', card.title])
  const low = rest.length ? bottomStats - 24 : cardSize.height - 30
  pen.font(14)
  pen.text(card.date === localDate() ? 'Today I walked' : 'I walked', margin, low - 112, colors.strong)
  pen.title(formatValue(steps), low - 34, 88, room + 4, colors.strong, margin - 4)
  pen.title(steps === 1 ? 'step' : 'steps', low, 25, room, colors.strong)
  if (rest.length) pen.stats(bottomStats, rest, colors)
}
