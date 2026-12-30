import { queryOptions } from '@tanstack/react-query'

/** Typical weights in kg, lightest first. A jumbo jet is a Boeing 747-400 without fuel, people or cargo. */
export const things = [
  { file: 'washer', kg: 80, one: 'washing machine', many: 'washing machines' },
  { file: 'carabao', kg: 470, one: 'carabao', many: 'carabaos' },
  { file: 'piano', kg: 480, one: 'grand piano', many: 'grand pianos' },
  { file: 'car', kg: 1_500, one: 'car', many: 'cars' },
  { file: 'rhino', kg: 2_300, one: 'rhino', many: 'rhinos' },
  { file: 'elephant', kg: 6_000, one: 'elephant', many: 'elephants' },
  { file: 'bus', kg: 12_000, one: 'city bus', many: 'city buses' },
  { file: 'whale', kg: 110_000, one: 'blue whale', many: 'blue whales' },
  { file: 'jet', kg: 180_000, one: 'jumbo jet', many: 'jumbo jets' },
] as const
export type Comparison = { file: string; count: number; name: string; about: 'about' | 'more than' }

/**
 * What the kg lifted weighs as much as, or null for less than one washing machine. When several things fit, the date
 * picks one, so days differ but the same day always shows the same thing.
 */
export function compareWeight(kg: number, date: string): Comparison | null {
  const countOf = (thing: (typeof things)[number]) => Math.round(kg / thing.kg)
  const fits = things.filter((thing) => countOf(thing) >= 2 && countOf(thing) <= 9)
  const day = Math.round(Date.parse(date) / 86_400_000)
  const thing = fits.length
    ? fits[day % fits.length]!
    : (things.filter((item) => item.kg <= kg).at(-1) ?? (kg >= things[0].kg * 0.9 ? things[0] : null))
  if (!thing) return null
  const count = countOf(thing)
  return {
    file: thing.file,
    count,
    name: count === 1 ? thing.one : thing.many,
    about: count === 1 && kg > thing.kg * 1.1 ? 'more than' : 'about',
  }
}

/** How many stand on each platform, from the top, so they are drawn as large as the space allows. */
export function platforms(count: number, aspect: number, width: number, height: number) {
  let best = { rows: [count], size: 0 }
  for (let levels = 1; levels <= Math.min(4, count); levels++) {
    const rows = Array.from({ length: levels }, (_, i) => Math.floor((count + i) / levels))
    const size = Math.min(width / across(rows.at(-1)!), height / (levels * (1 / aspect + platform)))
    if (size > best.size) best = { rows, size }
  }
  return best
}
/** In widths of one thing: half of each is behind the one before it, and a platform sticks out on both sides. */
export const overlap = 0.5
export const platform = 0.08
export const across = (count: number) => 1 + overlap * (count - 1) + 0.1

const files = import.meta.glob<string>('./things/*.svg', { eager: true, query: '?url', import: 'default' })

export type Lifted = Comparison & { image: HTMLImageElement }
export const liftedQuery = (kg: number, date: string) =>
  queryOptions({
    queryKey: ['lifted', kg, date] as const,
    queryFn: async (): Promise<Lifted | null> => {
      const comparison = compareWeight(kg, date)
      if (!comparison) return null
      const image = new Image()
      image.src = files[`./things/${comparison.file}.svg`]!
      await image.decode()
      return { ...comparison, image }
    },
    staleTime: Infinity,
  })
