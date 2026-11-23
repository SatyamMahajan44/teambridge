import { cleanup, configure, render } from '@testing-library/react'
import type { RenderResult } from '@testing-library/react'
import { afterEach } from 'vitest'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { DemoRoutes } from '../DemoRoutes'
import { GuideProvider } from '../components/layout/DemoGuide'
import { ToastProvider } from '../components/ui/Toast'
import { createSeedState } from '../data/seed'
import type { DemoRepository } from '../data/repository'
import { DemoProvider } from '../state/DemoProvider'
import { SearchProvider } from '../state/SearchProvider'
import type { DemoState } from '../types'

// Lazy-loaded pages compile on first import, which is slow under coverage instrumentation.
configure({ asyncUtilTimeout: 15_000 })

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

/** An in-memory repository so every test starts from fresh seed data and nothing leaks between tests. */
export function memoryRepository(initial: DemoState = createSeedState()): DemoRepository & { readonly saved: () => DemoState } {
  let current = initial
  return {
    load: () => current,
    save: (state) => {
      current = state
      return true
    },
    reset: () => {
      current = createSeedState()
      return current
    },
    saved: () => current,
  }
}

interface Options {
  readonly route?: string
  readonly repository?: DemoRepository
}

/** Renders arbitrary UI inside every provider the app uses, at a given route. */
export function renderWithProviders(ui: ReactNode, { route = '/', repository = memoryRepository() }: Options = {}): RenderResult {
  return render(
    <DemoProvider repository={repository}>
      <SearchProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={[route]}>
            <GuideProvider>{ui}</GuideProvider>
          </MemoryRouter>
        </ToastProvider>
      </SearchProvider>
    </DemoProvider>,
  )
}

/** Renders the whole demo app at a route, exactly as the browser build does. */
export function renderRoute(route: string, options: Omit<Options, 'route'> = {}): RenderResult {
  return renderWithProviders(<DemoRoutes />, { ...options, route })
}
