import { createBrowserRouter, redirect } from 'react-router-dom'
import type { RouteObject } from 'react-router-dom'
import { isApp } from './api/client'
import { AppShell } from './components/AppShell'
import { NotFound } from './components/shared'
import { TodayPage } from './pages/TodayPage'

// The phone reaches only the sync endpoint, so its settings are about syncing instead of AI connectors and MCP.
const settings: RouteObject[] = isApp
  ? [
      { path: 'more', lazy: async () => ({ Component: (await import('./local/PhoneMore')).PhoneMore }) },
      { path: 'month/:month', lazy: async () => ({ Component: (await import('./local/ShareMonth')).ShareMonth }) },
      { path: 'settings', loader: () => redirect('/more') },
      {
        path: 'settings/sync',
        lazy: async () => ({ Component: (await import('./local/settings/SyncSettings')).SyncSettings }),
      },
      {
        path: 'settings/reminders',
        lazy: async () => ({ Component: (await import('./local/settings/ReminderSettings')).ReminderSettings }),
      },
      {
        path: 'settings/health',
        lazy: async () => ({ Component: (await import('./local/settings/HealthSettings')).HealthSettings }),
      },
      {
        path: 'settings/privacy',
        lazy: async () => ({ Component: (await import('./local/settings/PrivacySettings')).PrivacySettings }),
      },
    ]
  : [
      { path: 'more', lazy: async () => ({ Component: (await import('./pages/MorePage')).MorePage }) },
      {
        path: 'settings',
        lazy: async () => ({ Component: (await import('./pages/SettingsPage')).SettingsPage }),
        children: [
          { index: true, loader: () => redirect('/settings/ai') },
          { path: 'ai', lazy: async () => ({ Component: (await import('./pages/AiSettingsPage')).AiSettingsPage }) },
          { path: 'mcp', lazy: async () => ({ Component: (await import('./pages/McpPage')).McpPage }) },
        ],
      },
      { path: 'integrations/mcp', loader: () => redirect('/settings/mcp') },
    ]

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { index: true, element: <TodayPage /> },
      { path: 'workouts', lazy: async () => ({ Component: (await import('./pages/WorkoutsPage')).WorkoutsPage }) },
      {
        path: 'workouts/:id',
        lazy: async () => ({ Component: (await import('./pages/WorkoutDetailPage')).WorkoutDetailPage }),
      },
      { path: 'routines', lazy: async () => ({ Component: (await import('./pages/RoutinesPage')).RoutinesPage }) },
      {
        path: 'routines/:id',
        lazy: async () => ({ Component: (await import('./pages/RoutinePage')).RoutinePage }),
      },
      {
        path: 'training-year',
        lazy: async () => ({ Component: (await import('./pages/TrainingYearPage')).TrainingYearPage }),
      },
      {
        path: 'measurements',
        lazy: async () => ({ Component: (await import('./pages/MeasurementsPage')).MeasurementsPage }),
      },
      {
        path: 'daily-log/:date?',
        lazy: async () => ({ Component: (await import('./pages/DailyLogPage')).DailyLogPage }),
      },
      { path: 'analysis', lazy: async () => ({ Component: (await import('./pages/AnalysisPage')).AnalysisPage }) },
      { path: 'progress', lazy: async () => ({ Component: (await import('./pages/ProgressPage')).ProgressPage }) },
      { path: 'settings/goals', lazy: async () => ({ Component: (await import('./pages/GoalsPage')).GoalsPage }) },
      ...settings,
      { path: '*', element: <NotFound /> },
    ],
  },
])
