import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { routeOf } from './base'
import './index.css'

// three.js is only fetched for the cat room, marked only for the plan page.
const Pets = lazy(() => import('./pets/Pets').then((m) => ({ default: m.Pets })))
const Plan = lazy(() => import('./Plan').then((m) => ({ default: m.Plan })))

// A few pages joined by plain links, so a path check below the repo prefix instead of a router.
const route = routeOf(window.location.pathname)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {route.page !== 'board' ? (
      <Suspense>{route.page === 'plan' ? <Plan issue={route.issue} /> : <Pets />}</Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
