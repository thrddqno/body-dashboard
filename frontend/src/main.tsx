import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router-dom'
import { isApp } from './api/client'
import { router } from './router'
import { makeQueryClient } from './api/queries'
import './index.css'

const queryClient = makeQueryClient()
if (isApp) {
  const openPath = (path: string) => {
    // The card can open the logging screen while it is already open. Back should not return to a second copy.
    const replace = [path, router.state.location.pathname + router.state.location.search].every((to) =>
      /^\/(workout\/|workouts\?log=)/.test(to),
    )
    void router.navigate(path, { replace })
  }
  void import('./local/app').then((phone) => phone.startPhoneApp(queryClient, openPath))
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
