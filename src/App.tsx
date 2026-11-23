import { Suspense, lazy } from 'react'
import { BrowserRouter } from 'react-router-dom'
import { DemoRoutes } from './DemoRoutes'
import { GuideProvider } from './components/layout/DemoGuide'
import { ToastProvider } from './components/ui/Toast'
import { IS_LIVE } from './live/mode'
import { DemoProvider } from './state/DemoProvider'
import { SearchProvider } from './state/SearchProvider'


const LiveApp = lazy(() => import('./live/LiveApp'))

export default function App() {
  if (IS_LIVE) return <Suspense fallback={null}><LiveApp /></Suspense>
  return <DemoApp />
}

function DemoApp() {
  return (
    <DemoProvider>
      <SearchProvider>
        <ToastProvider>
          <BrowserRouter>
            <GuideProvider>
              <DemoRoutes />
            </GuideProvider>
          </BrowserRouter>
        </ToastProvider>
      </SearchProvider>
    </DemoProvider>
  )
}
