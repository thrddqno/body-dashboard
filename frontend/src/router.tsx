import { createBrowserRouter, generatePath, redirect } from 'react-router-dom'
import type { RouteObject } from 'react-router-dom'
import { isApp } from './api/client'
import { AppShell } from './components/AppShell'
import { NotFound } from './components/shared'
import { TodayPage } from './pages/TodayPage'
import { startUrl } from './features/workouts/links'
import { localDate } from './utils/format'

/**
 * Old addresses and where their page is now. Bookmarks use them, and so do the Android widgets, reminders and Health
 * Connect, so they must keep working.
 */
const moved = {
  workouts: '/training/history',
  'workouts/:id': '/training/workouts/:id',
  routines: '/training',
  'routines/:id': '/training/routines/:id',
  'training-year': '/training/year',
  'month/:month': '/training/year/:month',
  measurements: '/progress',
  analysis: '/progress/analysis',
  more: '/you',
  settings: '/you',
  'settings/goals': '/you/goals',
  'settings/ai': '/you/ai',
  'settings/mcp': '/you/assistants',
  'integrations/mcp': '/you/assistants',
  'settings/sync': '/you/data',
  'settings/privacy': '/you/data',
  'settings/reminders': '/you/reminders',
  'settings/health': '/you/health',
}
const redirects: RouteObject[] = Object.entries(moved).map(([path, to]) => ({
  path,
  loader: ({ request, params }) => {
    const { search, searchParams } = new URL(request.url)
    if (path === 'measurements' && searchParams.has('new')) return redirect('/?check-in')
    const log = path === 'workouts' && searchParams.get('log')
    if (!log) return redirect(generatePath(to, params) + search)
    searchParams.delete('log')
    const rest = searchParams.toString()
    return redirect(`/workout/${encodeURIComponent(log)}${rest && `?${rest}`}`)
  },
}))

redirects.push({
  path: 'daily-log/:date?',
  loader: ({ params }) => redirect(params.date ? `/?date=${encodeURIComponent(params.date)}&check-in` : '/?check-in'),
})

const you: RouteObject[] = isApp
  ? [
      { index: true, lazy: async () => ({ Component: (await import('./local/PhoneYou')).PhoneYou }) },
      {
        path: 'health',
        lazy: async () => ({ Component: (await import('./local/settings/HealthSettings')).HealthSettings }),
      },
      {
        path: 'reminders',
        lazy: async () => ({ Component: (await import('./local/settings/ReminderSettings')).ReminderSettings }),
      },
      { path: 'data', lazy: async () => ({ Component: (await import('./local/settings/DataSettings')).DataSettings }) },
    ]
  : [
      { index: true, lazy: async () => ({ Component: (await import('./pages/YouPage')).YouPage }) },
      { path: 'ai', lazy: async () => ({ Component: (await import('./pages/AiSettingsPage')).AiSettingsPage }) },
      { path: 'assistants', lazy: async () => ({ Component: (await import('./pages/McpPage')).McpPage }) },
      { path: 'health', lazy: async () => ({ Component: (await import('./pages/YouPage')).HealthPage }) },
      { path: 'data', lazy: async () => ({ Component: (await import('./pages/YouPage')).DataPage }) },
    ]

export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      {
        index: true,
        element: <TodayPage />,
        // Placed widgets still ask for the old log menu, or for today's workout.
        loader: ({ request }) => {
          const add = new URL(request.url).searchParams.get('add')
          if (add == null) return null
          return redirect(add === 'workout' ? startUrl(localDate()) : '/')
        },
      },
      ...(isApp
        ? [
            {
              path: 'day/:date',
              lazy: async () => ({ Component: (await import('./local/SharePeriod')).ShareDay }),
            },
            {
              path: 'week/:date',
              lazy: async () => ({ Component: (await import('./local/SharePeriod')).ShareWeek }),
            },
          ]
        : []),
      { path: 'workout/:date', lazy: async () => ({ Component: (await import('./pages/WorkoutPage')).WorkoutPage }) },
      {
        path: 'training',
        children: [
          { index: true, lazy: async () => ({ Component: (await import('./pages/RoutinesPage')).RoutinesPage }) },
          { path: 'history', lazy: async () => ({ Component: (await import('./pages/WorkoutsPage')).WorkoutsPage }) },
          {
            path: 'year',
            lazy: async () => ({ Component: (await import('./pages/TrainingYearPage')).TrainingYearPage }),
          },
          ...(isApp
            ? [
                {
                  path: 'year/:period',
                  lazy: async () => ({ Component: (await import('./local/SharePeriod')).SharePeriod }),
                },
                {
                  path: 'records',
                  lazy: async () => ({ Component: (await import('./local/SharePeriod')).ShareRecords }),
                },
              ]
            : []),
          {
            path: 'routines/:id',
            lazy: async () => ({ Component: (await import('./pages/RoutinePage')).RoutinePage }),
          },
          {
            path: 'workouts/:id',
            lazy: async () => ({ Component: (await import('./pages/WorkoutDetailPage')).WorkoutDetailPage }),
          },
        ],
      },
      {
        path: 'progress',
        children: [
          {
            index: true,
            lazy: async () => ({ Component: (await import('./pages/MeasurementsPage')).MeasurementsPage }),
          },
          { path: 'daily', lazy: async () => ({ Component: (await import('./pages/DailyWeekPage')).DailyWeekPage }) },
          { path: 'analysis', lazy: async () => ({ Component: (await import('./pages/AnalysisPage')).AnalysisPage }) },
        ],
      },
      {
        path: 'you',
        lazy: async () => ({ Component: (await import('./pages/YouPage')).YouLayout }),
        children: [
          { path: 'goals', lazy: async () => ({ Component: (await import('./pages/GoalsPage')).GoalsPage }) },
          { path: 'appearance', lazy: async () => ({ Component: (await import('./pages/YouPage')).AppearancePage }) },
          ...you,
        ],
      },
      ...redirects,
      { path: '*', element: <NotFound /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
