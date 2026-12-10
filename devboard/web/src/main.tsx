import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './index.css'

// three.js is only fetched for the cat room, marked only for the plan page.
const Pets = lazy(() => import('./pets/Pets').then((m) => ({ default: m.Pets })))
const Plan = lazy(() => import('./Plan').then((m) => ({ default: m.Plan })))

// A few pages joined by plain links, so a path check instead of a router.
const path = window.location.pathname
const pets = /^\/pets\/?$/.test(path)
const plan = /^\/plan\/(\d+)\/?$/.exec(path)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {pets || plan ? (
      <Suspense>{plan ? <Plan issue={Number(plan[1])} /> : <Pets />}</Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
