import { lazy, Suspense } from 'react'
import { Intro } from './Intro.tsx'

// the tracing tool, at localhost:5173/?trace. `lazy` means its code is only fetched when it's used,
// and the DEV check means it only exists on your laptop, never on the published site
const Trace = lazy(() => import('./Trace.tsx'))
const tracing = import.meta.env.DEV && new URLSearchParams(window.location.search).has('trace')

// the writeup, one section after another. so far: the intro (the bowl + what's in it)
function App() {
  if (tracing) {
    return (
      <Suspense fallback={null}>
        <Trace />
      </Suspense>
    )
  }

  return (
    <main>
      <Intro />
    </main>
  )
}

export default App
