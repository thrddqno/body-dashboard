import { createMemoryRouter } from 'react-router-dom'
import { localDate } from './utils/format'

/** Opens an address in the website or the phone app and says where it ends. */
async function open(app: boolean, address: string) {
  vi.resetModules()
  vi.stubEnv('MODE', app ? 'app' : 'test')
  const { routes } = await import('./router')
  const router = createMemoryRouter(routes, { initialEntries: [address] })
  router.initialize()
  await vi.waitFor(
    () => expect(router.state.initialized && router.state.navigation.state === 'idle').toBe(true),
    20_000,
  )
  const { location, matches, errors } = router.state
  router.dispose()
  expect(errors).toBeNull()
  return { address: location.pathname + location.search, found: matches.at(-1)!.route.path !== '*' }
}
afterEach(() => vi.unstubAllEnvs())

const day = '2026-01-05'
const both = [
  ['/', '/'],
  ['/workouts', '/training/history'],
  [`/workouts?log=${day}`, `/workout/${day}`],
  [`/workouts?log=${day}&type=UPPER_A&id=8`, `/workout/${day}?type=UPPER_A&id=8`],
  [`/workouts?log=${day}&type=Push+day&finish`, `/workout/${day}?type=Push+day&finish=`],
  [`/workouts?log=${day}&form`, `/workout/${day}?form=`],
  ['/workouts/8', '/training/workouts/8'],
  ['/workouts/8?done', '/training/workouts/8?done'],
  ['/workouts/8?camera', '/training/workouts/8?camera'],
  ['/workouts/8?share', '/training/workouts/8?share'],
  ['/routines', '/training'],
  ['/routines/new', '/training/routines/new'],
  ['/routines/r1', '/training/routines/r1'],
  ['/training-year', '/training/year'],
  ['/measurements', '/progress'],
  ['/measurements?new', '/?check-in'],
  ['/analysis', '/progress/analysis'],
  ['/progress', '/progress'],
  ['/more', '/you'],
  ['/settings', '/you'],
  ['/settings/goals', '/you/goals'],
  ['/settings/sync', '/you/data'],
  ['/settings/privacy', '/you/data'],
  ['/settings/health', '/you/health'],
  ['/daily-log', '/?check-in'],
  [`/daily-log/${day}`, `/?date=${day}&check-in`],
  // Placed widgets still send these.
  ['/?add', '/'],
  ['/?add=workout', `/workout/${localDate()}?start`],
  [`/?date=${day}`, `/?date=${day}`],
] as const
it.each(both.flatMap(([from, to]) => [false, true].map((app) => ({ from, to, app }))))(
  '$from opens $to (app: $app)',
  async ({ from, to, app }) => {
    expect(await open(app, from)).toEqual({ address: to, found: true })
  },
)

it.each([
  ['/settings/ai', '/you/ai'],
  ['/settings/mcp', '/you/assistants'],
  ['/integrations/mcp', '/you/assistants'],
])('%s opens %s on the website', async (from, to) => {
  expect(await open(false, from)).toEqual({ address: to, found: true })
})

it.each([
  [`/month/2026-01?share`, '/training/year/2026-01?share'],
  [`/day/${day}?share`, `/day/${day}?share`],
  ['/settings/reminders', '/you/reminders'],
])('%s opens %s in the app', async (from, to) => {
  expect(await open(true, from)).toEqual({ address: to, found: true })
})

it.each([false, true])('every section, tab and category is a page (app: %s)', async (app) => {
  vi.resetModules()
  vi.stubEnv('MODE', app ? 'app' : 'test')
  const { sections, youPages } = await import('./app/navigation')
  expect(sections.map((section) => section.label)).toEqual(['Today', 'Training', 'Progress', 'You'])
  for (const { to } of [...sections, ...sections.flatMap((section) => section.tabs ?? []), ...youPages])
    expect(await open(app, to)).toEqual({ address: to, found: true })
})
it('marks one section for every address', async () => {
  const { sections, inSection } = await import('./app/navigation')
  const marked = (path: string) => sections.filter((section) => inSection(section, path)).map(({ label }) => label)
  expect(marked('/')).toEqual(['Today'])
  expect(marked(`/workout/${day}`)).toEqual(['Today'])
  expect(marked('/training/workouts/8')).toEqual(['Training'])
  expect(marked('/progress/analysis')).toEqual(['Progress'])
  expect(marked('/you/data')).toEqual(['You'])
})
