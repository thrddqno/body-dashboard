import { createBrowserRouter, redirect } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { NotFound } from './components/shared'
import { TodayPage } from './pages/TodayPage'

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
      {
        path: 'measurements',
        lazy: async () => ({ Component: (await import('./pages/MeasurementsPage')).MeasurementsPage }),
      },
      {
        path: 'daily-log/:date?',
        lazy: async () => ({ Component: (await import('./pages/DailyLogPage')).DailyLogPage }),
      },
      { path: 'analysis', lazy: async () => ({ Component: (await import('./pages/AnalysisPage')).AnalysisPage }) },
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
      { path: '*', element: <NotFound /> },
    ],
  },
])
