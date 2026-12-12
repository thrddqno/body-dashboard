import { jsPDF } from 'jspdf'
import type { TrainingPlan } from '../../api/contracts'
import { fullDate, dateLabel } from '../../utils/format'
import { guideModel } from './model'

const images = import.meta.glob('/public/exercises/*.{webp,png,jpg,jpeg}', {
  eager: true, query: '?inline', import: 'default',
}) as Record<string, string>

// The supplied phone guide owns this export palette, independently of app theme.
const palette = { paper: '#f7f4ec', ink: '#211f1a', copper: '#ae602d',
  muted: '#655e53', line: '#d8d0c0', badge: '#f4e3d3', white: '#fffaf1' }

export function createGuide(plan: TrainingPlan) {
  const model = guideModel(plan)
  const pdf = new jsPDF({ unit: 'pt', format: [324, 576], compress: true })
  let y = 22
  const width = 280
  function page() {
    pdf.setFillColor(palette.paper)
    pdf.rect(0, 0, 324, 576, 'F')
    y = 22
  }
  function nextPage() { pdf.addPage(); page() }
  function lines(value: string, size: number, bold: boolean, maxWidth = width): string[] {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal')
    pdf.setFontSize(size)
    return pdf.splitTextToSize(value, maxWidth) as string[]
  }
  function draw(value: string, x: number, top: number, size = 11, bold = false,
    color = palette.ink, maxWidth = width) {
    const wrapped = lines(value, size, bold, maxWidth)
    pdf.setTextColor(color)
    pdf.text(wrapped, x, top + size, { lineHeightFactor: 1.2 })
    return wrapped.length * size * 1.2
  }
  function ensure(height: number) {
    if (y + height > 535) nextPage()
  }
  function paragraph(value: string, x = 22, maxWidth = width) {
    for (const line of lines(value, 11, false, maxWidth)) {
      ensure(13.2)
      draw(line, x, y, 11, false, palette.ink, maxWidth)
      y += 13.2
    }
  }
  function heading(value: string, firstItem = '') {
    ensure(20 + Math.min(45, lines(firstItem, 11, false, 254).length * 14.3))
    draw(value, 22, y, 10, true, palette.copper)
    y += 14
  }
  function roundRect(x: number, top: number, w: number, h: number, radius: number, fill: string) {
    pdf.setFillColor(fill)
    pdf.roundedRect(x, top, w, h, radius, radius, 'F')
  }
  function circleLabel(value: string, top: number) {
    pdf.setFillColor(palette.copper)
    pdf.circle(31, top + 8, 9, 'F')
    const labelWidth = pdf.getStringUnitWidth(value) * 10 / pdf.internal.scaleFactor
    draw(value, 31 - labelWidth / 2, top + 1, 10, true, palette.white)
  }
  function items(values: string[], kind: 'bullet' | 'number' | 'cross') {
    values.forEach((value, index) => {
      ensure(Math.min(48, lines(value, 11, false, 254).length * 14.3))
      if (kind === 'number') circleLabel(String(index + 1), y)
      if (kind === 'bullet') {
        pdf.setFillColor(palette.copper); pdf.circle(30, y + 7, 2.4, 'F')
      }
      if (kind === 'cross') {
        pdf.setDrawColor(palette.copper); pdf.setLineWidth(1.5)
        pdf.line(26, y + 3, 34, y + 11); pdf.line(34, y + 3, 26, y + 11)
      }
      paragraph(value, 50, 252)
      y += 4
    })
  }
  page()
  const coverTitleHeight = lines(model.name, 46, true).length * 46 * 1.3
  const bandHeight = Math.max(170, 70 + coverTitleHeight + (model.description ? 32 : 0))
  pdf.setFillColor(palette.copper)
  pdf.rect(0, 0, 324, bandHeight, 'F')
  draw("TODAY'S SESSION", 22, 25, 10, true, palette.white)
  let coverY = 45 + draw(model.name, 22, 45, 46, true, palette.white)
  if (model.description) coverY += draw(model.description, 22, coverY + 3, 14, false, palette.white) + 10
  draw(fullDate(model.date), 22, coverY + 3, 12, false, palette.white)
  y = bandHeight + 24
  heading("TODAY'S ORDER")
  model.exercises.forEach((exercise, index) => {
    const setWidth = exercise.sets ? Math.min(90, pdf.getTextWidth(exercise.sets) + 10) : 0
    const nameWidth = 252 - setWidth
    const rowHeight = Math.max(29, lines(exercise.name, 12, false, nameWidth).length * 15.6 + 7)
    ensure(rowHeight)
    circleLabel(String(index + 1), y)
    draw(exercise.name, 50, y, 12, false, palette.ink, nameWidth)
    if (exercise.sets) {
      const setLines = lines(exercise.sets, 11, true, setWidth)
      pdf.setTextColor(palette.muted)
      pdf.text(setLines, 302, y + 12, { align: 'right' })
    }
    y += rowHeight
  })
  ensure(65)
  pdf.setDrawColor(palette.line); pdf.setLineWidth(0.7)
  pdf.line(22, y + 3, 302, y + 3); y += 14
  paragraph('Swipe through for how to set up, perform and avoid mistakes on each lift. Do 1 light warm-up set of your first exercise before the working sets. Enter your sets in Body Dashboard afterwards.')
  model.exercises.forEach((exercise, index) => {
    nextPage()
    const gap = Math.min(4, 100 / model.exercises.length)
    const segment = (width - gap * (model.exercises.length - 1)) / model.exercises.length
    model.exercises.forEach((_, position) => roundRect(22 + position * (segment + gap), y,
      segment, 4, Math.min(2, segment / 2), position <= index ? palette.copper : palette.line))
    y += 15
    draw(`EXERCISE ${index + 1} OF ${model.exercises.length}`, 22, y, 9, true, palette.muted)
    y += 22
    lines(exercise.sets ?? '', 12, true)
    const badgeWidth = exercise.sets ? Math.max(64, Math.min(100, pdf.getTextWidth(exercise.sets) + 22)) : 0
    const titleWidth = width - (badgeWidth ? badgeWidth + 10 : 0)
    const titleHeight = draw(exercise.name, 22, y, 23, true, palette.ink, titleWidth)
    if (exercise.sets) {
      roundRect(302 - badgeWidth, y, badgeWidth, 30, 8, palette.badge)
      draw(exercise.sets, 302 - badgeWidth + 10, y + 7, 12, true, palette.copper, badgeWidth - 20)
    }
    y += Math.max(30, titleHeight) + 7
    let tagX = 22
    const guidance = exercise.guidance
    guidance?.muscles.forEach(muscle => {
      lines(muscle, 10, false)
      const tagWidth = pdf.getTextWidth(muscle) + 16
      if (tagX + tagWidth > 302) { y += 24; tagX = 22 }
      ensure(23)
      pdf.setDrawColor(palette.line); pdf.setLineWidth(1)
      pdf.setFillColor(palette.white)
      pdf.roundedRect(tagX, y, tagWidth, 20, 10, 10, 'FD')
      draw(muscle, tagX + 8, y + 3, 10, false, palette.muted, tagWidth)
      tagX += tagWidth + 6
    })
    if (guidance?.muscles.length) y += 30
    const imagePaths = [guidance?.image, guidance?.endImage].filter(Boolean) as string[]
    const available = imagePaths.map(path => images[`/public${path}`]).filter(Boolean)
    if (available.length) {
      ensure(106)
      const photoWidth = available.length > 1 ? 136 : 180
      available.forEach((image, position) => {
        const x = 22 + position * 144
        pdf.addImage(image, x, y, photoWidth, photoWidth * 2 / 3)
        roundRect(x + 6, y + 5, 34, 14, 7, palette.copper)
        draw(position === 0 ? 'START' : 'END', x + 11, y + 7, 7, true, palette.white)
      })
      y += photoWidth * 2 / 3 + 4
      draw(`Reference photo: ${guidance?.photoLabel ?? exercise.name}`, 22, y, 8, false, palette.muted)
      y += 13
    }
    if (guidance) {
      heading('SET UP', guidance.setup[0]); items(guidance.setup, 'bullet')
      heading('DO IT', guidance.steps[0]); items(guidance.steps, 'number')
      heading('AVOID', guidance.avoid[0]); items(guidance.avoid, 'cross')
    } else paragraph('No guidance available yet')
    if (exercise.plan.length) { heading('Plan', exercise.plan[0]); items(exercise.plan, 'bullet') }
  })
  const total = pdf.getNumberOfPages()
  for (let number = 1; number <= total; number++) {
    pdf.setPage(number)
    draw(`${model.name} | ${dateLabel(model.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}`,
      22, 555, 8, false, palette.muted, 235)
    pdf.text(`${number} / ${total}`, 302, 563, { align: 'right' })
    if (number === 1 && model.exercises.some(exercise => exercise.guidance?.image)) {
      draw('Photos: free-exercise-db (public domain, Unlicense).', 22, 541, 7, false, palette.muted)
    }
  }
  return { pdf, filename: `todays-session-${model.slug}-${model.date}.pdf` }
}

export async function downloadGuide(plan: TrainingPlan) {
  const { pdf, filename } = createGuide(plan)
  await pdf.save(filename, { returnPromise: true })
}
