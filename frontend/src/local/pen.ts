import { formatValue } from '../utils/format'

/** The layout is drawn in these units and enlarged to 1080 by 1920, the size of a story. */
export const cardSize = { width: 270, height: 480 }
export const cardScale = 4
export const margin = 20
export const room = cardSize.width - 2 * margin
/** The numbers at the bottom of a card, from their line down. */
export const statsHeight = 49
export const bottomStats = cardSize.height - margin - statsHeight

// Shared images look the same whatever theme the app uses.
export const ink = '#2b1d15'
export const muted = '#574231'
export const cream = '#fff9ee'
export const paper = '#fdf6ee'
export const copper = '#8f4327'
export const green = '#3a5e42'
export const gold = '#f3b27f'
export const onGold = '#2b1508'
export const quietCream = 'rgba(255, 249, 238, 0.88)'
export const creamLine = 'rgba(255, 249, 238, 0.35)'
const sans = 'system-ui, sans-serif'
const shade = (opacity: number) => `rgba(15, 10, 7, ${opacity})`

export const icons = {
  pulse: 'M10 32h12l6-18 10 36 6-18h10',
  trophy:
    'M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3M4 22h16M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1zM6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3',
  check: 'M20 6 9 17l-5-5',
  moon: 'M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401',
  footprints:
    'M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0ZM20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0ZM16 17h4M4 13h4',
  flame: 'M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4',
  dumbbell:
    'M14.4 14.4 9.6 9.6M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829zM5.343 2.515a2 2 0 1 1 2.829 2.828l1.767-1.768a2 2 0 1 1 2.829 2.829L6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1-2.828-2.829z',
}

export type Stat = readonly [label: string, value: string, unit?: string]
export type Colors = { strong: string; quiet: string; line: string; accent: string }

/** Tonnes from a million kg, so a year fits. */
export const volumeStat = (kg: number): Stat =>
  kg >= 1_000_000
    ? ['Volume', formatValue(Math.round(kg / 1000)), ' t']
    : ['Volume', formatValue(Math.round(kg)), ' kg']

/** Empties the canvas and returns what the share cards are drawn with. */
export function penFor(canvas: HTMLCanvasElement, scale: number) {
  const { width, height } = cardSize
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  let deep = false

  const font = (size: number, weight = 600) => {
    ctx.font = `${weight} ${size}px ${sans}`
    // Heavy letters look loose at their normal spacing.
    ctx.letterSpacing = `${weight > 700 ? -0.035 * size : 0}px`
  }
  const text = (value: string, x: number, y: number, color: string, align: CanvasTextAlign = 'left') => {
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(value, x, y)
    // A second time makes the shadow strong enough for small text on a bright photo.
    if (deep) ctx.fillText(value, x, y)
  }
  const shorten = (value: string, max: number) => {
    let end = value.length
    while (end > 1 && ctx.measureText(end < value.length ? `${value.slice(0, end)}…` : value).width > max) end--
    return end < value.length ? `${value.slice(0, end).trimEnd()}…` : value
  }
  /** Uses the largest size that fits, down to half, and returns it. A name that is still too long is cut. */
  const title = (value: string, y: number, size: number, max: number, color: string, x = margin, weight = 900) => {
    font(size, weight)
    const fitted = size * Math.max(0.5, Math.min(1, max / ctx.measureText(value).width))
    font(fitted, weight)
    const shown = shorten(value, max + 0.5)
    text(shown, x, y, color)
    return { size: fitted, end: x + ctx.measureText(shown).width }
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
  const plainly = (draw: () => void) => {
    ctx.save()
    ctx.shadowColor = 'transparent'
    draw()
    ctx.restore()
  }
  const box = (x: number, y: number, w: number, h: number, radius: number, color: string | CanvasGradient) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, radius)
    ctx.fill()
  }
  const gradient = (from: number, to: number, light: string, dark: string) => {
    const fill = ctx.createLinearGradient(0, from, 0, to)
    fill.addColorStop(0, light)
    fill.addColorStop(1, dark)
    return fill
  }
  /** Everything drawn inside throws a soft shadow, so it looks raised. */
  const raised = (blur: number, draw: () => void) => {
    ctx.save()
    ctx.shadowColor = 'rgba(40, 12, 2, 0.6)'
    ctx.shadowBlur = blur * scale
    ctx.shadowOffsetY = (blur / 2) * scale
    draw()
    ctx.restore()
  }
  const disc = (x: number, y: number, radius: number, light: string, dark: string) =>
    raised(28, () =>
      box(x - radius, y - radius, 2 * radius, 2 * radius, radius, gradient(y - radius, y + radius, light, dark)),
    )
  const softShadow = (opacity: number) => {
    deep = opacity > 0.5
    ctx.shadowColor = shade(opacity)
    ctx.shadowBlur = 5 * scale
  }
  const fade = (from: number, to: number, stops: [number, number][]) => {
    const fill = ctx.createLinearGradient(0, from, 0, to)
    for (const [at, opacity] of stops) fill.addColorStop(at, shade(opacity))
    ctx.fillStyle = fill
    ctx.fillRect(0, from, width, to - from)
  }
  /** The photo stays bright: it is darker only behind the date and the text. */
  const shadeFor = (side: 'top' | 'bottom', top: number, tall: number) => {
    if (side === 'top')
      return fade(0, top + tall + 60, [
        [0, 0.7],
        [0.75, 0.6],
        [1, 0],
      ])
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
  const logo = (x: number, y: number, color: string) => icon(icons.pulse, x - 4, y - 14, 26, color, 5.5, 64)
  const header = (label: string, color: string, labelColor = color) => {
    logo(margin, 29, color)
    font(11.5)
    text(label, width - margin, 33, labelColor, 'right')
  }
  /** Up to three numbers under a line. `starts` says where each begins, as a share of the width. */
  const stats = (top: number, items: Stat[], colors: Colors, starts = [0, 0.32, 0.57]) => {
    plainly(() => {
      ctx.fillStyle = colors.line
      ctx.fillRect(margin, top, room, 1)
    })
    items.forEach(([label, value, unit = ''], index) => {
      const x = margin + starts[index]! * room
      const max = ((items[index + 1] ? starts[index + 1]! : 1.02) - starts[index]! - 0.02) * room
      font(11)
      const unitWidth = ctx.measureText(unit).width
      const { end } = title(value, top + 31, 19, max - unitWidth, colors.accent, x, 800)
      font(11)
      text(unit, end, top + 31, colors.accent)
      font(10.5, 500)
      text(label, x, top + 47, colors.quiet)
    })
  }
  const copperBackground = () => {
    const fill = ctx.createLinearGradient(width * 0.2, 0, width * 0.7, height)
    fill.addColorStop(0, '#a3502f')
    fill.addColorStop(0.55, '#7c3720')
    fill.addColorStop(1, '#4d2011')
    ctx.fillStyle = fill
    ctx.fillRect(0, 0, width, height)
  }
  /**
   * The background, logo and date of a card. A sticker is see-through and has no date. Cards with small text get a dark
   * panel there, so they can be read over any photo.
   */
  const surface = (
    kind: 'copper' | 'paper' | 'photo',
    label: string,
    sticker: boolean,
    decorate?: () => void,
  ): Colors => {
    if (kind === 'paper' && !sticker) {
      ctx.fillStyle = paper
      ctx.fillRect(0, 0, width, height)
      header(label, copper, ink)
      return { strong: ink, quiet: muted, line: '#e4d0bf', accent: copper }
    }
    if (!sticker) {
      // A photo is already drawn.
      if (kind === 'copper') copperBackground()
      decorate?.()
      header(label, cream)
    } else {
      if (kind === 'paper') box(8, 8, width - 16, height - 16, 20, 'rgba(36, 21, 14, 0.8)')
      else softShadow(0.7)
      logo(margin, 29, cream)
    }
    return { strong: cream, quiet: quietCream, line: creamLine, accent: cream }
  }
  const discs = () => {
    disc(240, 186, 150, '#b05a37', '#8f4226')
    disc(84, 134, 56, '#f8bd92', '#e08f5c')
  }
  return {
    ctx,
    font,
    text,
    title,
    shorten,
    icon,
    plainly,
    box,
    gradient,
    raised,
    disc,
    discs,
    softShadow,
    shadeFor,
    logo,
    header,
    stats,
    copperBackground,
    surface,
  }
}
