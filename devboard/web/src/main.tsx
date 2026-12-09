import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './index.css'

// three.js is only fetched for the cat room.
const Pets = lazy(() => import('./pets/Pets').then((m) => ({ default: m.Pets })))

// Two pages joined by plain links, so a path check instead of a router.
const pets = /^\/pets\/?$/.test(window.location.pathname)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {pets ? (
      <Suspense>
        <Pets />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
