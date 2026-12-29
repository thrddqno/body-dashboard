import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router-dom'
import { isApp } from './api/client'
import { router } from './router'
import { makeQueryClient } from './api/queries'
import './index.css'

const queryClient = makeQueryClient()
if (isApp)
  void import('./local/app').then((phone) => phone.startPhoneApp(queryClient, (path) => void router.navigate(path)))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
