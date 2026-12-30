import type { TrainingDay } from '../api/contracts'
import { mainMuscles } from '../features/exercises/muscles'
import { bestOf, level, monthRange, totals, weekday } from '../features/training-year/squares'
import { dateLabel, formatValue, shiftDate } from '../utils/format'
import { bottomStats, cream, ink, margin, muted, penFor, room, volumeStat, type Stat } from './pen'

const shades = {
  paper: ['#f0e2d5', '#eabf9f', '#dd9166', '#a4502d', '#6f2c14'],
  dark: ['rgba(255, 249, 238, 0.14)', '#c9794f', '#e29566', '#f4b688', '#ffe0c5'],
  // Straight over a photo, empty days stay visible on light and dark parts.
  photo: ['rgba(60, 40, 28, 0.55)', '#c9794f', '#e29566', '#f4b688', '#ffe0c5'],
}
const letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const monthName = (month: string) => dateLabel(`${month}-01`, { month: 'long' })

/** Each day of a month with its place in the grid and how hard it was, from 0 to 4. */
function* squares(month: string, days: TrainingDay[], best: number) {
  const { from, to } = monthRange(month)
  const trained = new Map(days.map((day) => [day.date, day]))
  for (let date = from, index = weekday(from); date <= to; date = shiftDate(date, 1), index++)
    yield {
      day: Number(date.slice(8)),
      column: index % 7,
      row: Math.floor(index / 7),
      level: level(trained.get(date), best, 'sets'),
    }
}

export type MonthCard = { month: string; days: TrainingDay[]; heat: Record<string, number>; records: number }

export function drawMonth(canvas: HTMLCanvasElement, scale: number, sticker: boolean, card: MonthCard) {
  const pen = penFor(canvas, scale)
  const { font, text } = pen
  const colors = pen.surface('paper', card.month.slice(0, 4), sticker)
  pen.title(monthName(card.month), 92, 37, room, colors.strong)
  const gap = 5
  const size = (room - 6 * gap) / 7
  const top = 129
  font(10.5)
  letters.forEach((letter, i) => text(letter, margin + i * (size + gap) + size / 2, top - 8, colors.strong, 'center'))
  let end = top
  for (const { day, column, row, level: step } of squares(card.month, card.days, bestOf(card.days, 'sets'))) {
    const x = margin + column * (size + gap)
    const y = top + row * (size + gap)
    pen.box(x, y, size, size, 9, shades[sticker ? 'dark' : 'paper'][step]!)
    const onShade = sticker ? (step ? ink : cream) : step > 2 ? cream : step ? ink : muted
    text(String(day), x + size / 2, y + size / 2 + 3.8, onShade, 'center')
    end = y + size
  }
  const muscles = mainMuscles(card.heat)
  font(10.5, 500)
  if (muscles) text(pen.shorten(`Mostly ${muscles.toLowerCase()}`, room), margin, end + 21, colors.quiet)
  const sum = totals(card.days)
  pen.stats(
    bottomStats,
    [[sum.days === 1 ? 'Day' : 'Days', String(sum.days)], ['Sets', formatValue(sum.sets)], volumeStat(sum.volumeKg)],
    colors,
  )
}

const totalsRow = (days: TrainingDay[], records: number): Stat[] => {
  const sum = totals(days)
  const row: Stat[] = [['Sets', formatValue(sum.sets)]]
  if (records) row.push([records === 1 ? 'Record' : 'Records', formatValue(records)])
  return [...row, volumeStat(sum.volumeKg)]
}

export function drawMonthPoster(canvas: HTMLCanvasElement, scale: number, sticker: boolean, card: MonthCard) {
  const pen = penFor(canvas, scale)
  const colors = pen.surface('copper', card.month.slice(0, 4), sticker)
  const gap = 8
  const size = (room - 6 * gap) / 7
  pen.font(10.5)
  letters.forEach((letter, i) => pen.text(letter, margin + i * (size + gap) + size / 2, 65, colors.strong, 'center'))
  pen.plainly(() => {
    for (const { column, row, level: step } of squares(card.month, card.days, bestOf(card.days, 'sets')))
      pen.box(margin + column * (size + gap), 73 + row * 28, size, 23, 9, shades[sticker ? 'photo' : 'dark'][step]!)
  })
  const { days } = totals(card.days)
  pen.title(String(days), 353, 112, room, colors.strong, margin - 5)
  pen.title(`${days === 1 ? 'day' : 'days'} in ${monthName(card.month)}`, 386, 25, room, colors.strong)
  pen.stats(bottomStats, totalsRow(card.days, card.records), colors)
}

export type YearCard = { year: string; current: boolean; days: TrainingDay[]; records: number }
const months = (year: string) => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
const inMonth = (days: TrainingDay[], month: string) => days.filter((day) => day.date.startsWith(month))

export function drawYear(canvas: HTMLCanvasElement, scale: number, sticker: boolean, card: YearCard) {
  const pen = penFor(canvas, scale)
  const colors = pen.surface('paper', card.year, sticker)
  const count = card.days.length
  pen.title(`${count} training ${count === 1 ? 'day' : 'days'}`, 80, 27, room, colors.strong)
  const best = bestOf(card.days, 'sets')
  const cell = 8.8
  months(card.year).forEach((month, index) => {
    const x = margin + (index % 3) * ((room - 7 * cell + 1.6) / 2)
    const y = 107 + Math.floor(index / 3) * 77
    pen.font(9.5)
    pen.text(dateLabel(`${month}-01`, { month: 'short' }), x, y, colors.quiet)
    for (const { column, row, level: step } of squares(month, inMonth(card.days, month), best))
      pen.box(x + column * cell, y + 6 + row * cell, 7.2, 7.2, 2.4, shades[sticker ? 'dark' : 'paper'][step]!)
  })
  pen.stats(bottomStats, totalsRow(card.days, card.records), colors)
}

/** The month with the most training days, the latest one if several have as many. */
export function bestMonth({ year, days }: YearCard) {
  return months(year)
    .map((month) => ({ month, days: inMonth(days, month).length }))
    .reduce((best, item) => (item.days >= best.days ? item : best))
}

export function drawYearPoster(canvas: HTMLCanvasElement, scale: number, sticker: boolean, card: YearCard) {
  const pen = penFor(canvas, scale)
  const colors = pen.surface('copper', card.year, sticker, pen.discs)
  const best = bestMonth(card)
  const count = card.days.length
  const unit = count === 1 ? 'day' : 'days'
  pen.font(14)
  pen.text('I trained on', margin, 235, colors.strong)
  pen.title(String(count), 330, 112, room + 5, colors.strong, margin - 5)
  pen.title(card.current ? `${unit} this year` : `${unit} in ${card.year}`, 365, 25, room, colors.strong)
  pen.font(12.5)
  pen.text(
    `Best month: ${monthName(best.month)}, ${best.days} ${best.days === 1 ? 'day' : 'days'}`,
    margin,
    389,
    colors.strong,
  )
  pen.stats(bottomStats, totalsRow(card.days, card.records), colors)
}
