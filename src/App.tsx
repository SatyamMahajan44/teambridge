import { Suspense, lazy } from 'react'
import { LIVE_CONFIG } from './live/mode'

const LiveApp = lazy(() => import('./live/LiveApp'))

/** Shown only when the site was built without its Supabase settings (a deployment mistake). */
function NotConfigured() {
  return (
    <main className="mx-auto max-w-xl px-4 py-24 text-center sm:px-6">
      <h1 className="text-3xl font-medium">TeamBridge is temporarily unavailable</h1>
      <p className="mt-4 leading-relaxed text-ink-soft">The site could not connect to its database. Please try again later.</p>
    </main>
  )
}

export default function App() {
  if (!LIVE_CONFIG) return <NotConfigured />
  return <Suspense fallback={null}><LiveApp /></Suspense>
}
