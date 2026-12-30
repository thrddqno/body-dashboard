import { formatValue, recordDate } from '../utils/format'
import { cardSize, gold, icons, margin, onGold, penFor, room } from './pen'
import type { SetRecord } from './rules'

/** `sets` has the heaviest set of each exercise, heaviest first. */
export type RecordsCard = { date: string; sets: SetRecord[] }
const reps = (count: number) => `${count} ${count === 1 ? 'rep' : 'reps'}`

export function drawTopRecords(canvas: HTMLCanvasElement, scale: number, sticker: boolean, card: RecordsCard) {
  const pen = penFor(canvas, scale)
  const { ctx, font, text } = pen
  const colors = pen.surface('copper', recordDate(card.date), sticker)
  const top = card.sets.slice(0, 3)
  const sizes = [92, 64, 50]
  const space = 40
  let y = cardSize.height - 26 - top.reduce((sum, _, i) => sum + sizes[i]! * 0.72 + space, 0) + space - 20
  pen.plainly(() => {
    font(11.5, 700)
    const name = top.length === 1 ? 'Personal record' : 'Personal records'
    pen.box(margin, y - 41, ctx.measureText(name).width + 38, 25, 12.5, gold)
    pen.icon(icons.trophy, margin + 10, y - 35, 13, onGold, 2.2)
    text(name, margin + 27, y - 24.5, onGold)
  })
  top.forEach((set, index) => {
    const base = y + sizes[index]! * 0.72
    const unit = set.weightKg ? 'kg' : reps(set.reps).split(' ')[1]!
    font(22, 800)
    const wide = ctx.measureText(unit).width + 8
    const value = formatValue(set.weightKg || set.reps)
    const { end } = pen.title(value, base, sizes[index]!, room - wide, colors.strong, margin - 2)
    font(22, 800)
    text(unit, end + 8, base, colors.strong)
    font(13)
    const suffix = set.weightKg ? ` for ${reps(set.reps)}` : ''
    const name = pen.shorten(set.name, room - ctx.measureText(suffix).width)
    text(name + suffix, margin, base + 20, colors.strong)
    y = base + space
  })
}

const listed = 7

export function drawRecordList(canvas: HTMLCanvasElement, scale: number, sticker: boolean, card: RecordsCard) {
  const pen = penFor(canvas, scale)
  const { ctx, font, text } = pen
  const colors = pen.surface('paper', recordDate(card.date), sticker)
  pen.title('My records', 92, 37, room, colors.strong)
  const tall = 44
  card.sets.slice(0, listed).forEach((set, index) => {
    const y = 106 + index * tall
    const base = y + tall / 2 + 5
    let right = margin + room
    if (set.weightKg) {
      font(12)
      const times = ` × ${set.reps}`
      text(times, right, base, colors.quiet, 'right')
      right -= ctx.measureText(times).width
    }
    font(18, 800)
    const value = set.weightKg ? `${formatValue(set.weightKg)} kg` : reps(set.reps)
    text(value, right, base, colors.accent, 'right')
    right -= ctx.measureText(value).width
    font(13)
    text(pen.shorten(set.name, right - margin - 10), margin, base, colors.strong)
    ctx.fillStyle = sticker ? colors.line : '#eadccf'
    ctx.fillRect(margin, y + tall - 1, room, 1)
  })
  const end = 106 + Math.min(card.sets.length, listed) * tall
  font(10.5, 500)
  const all = card.sets.length <= listed
  text(all ? 'Heaviest set of each exercise' : `My ${listed} heaviest exercises`, margin, end + 21, colors.quiet)
}
