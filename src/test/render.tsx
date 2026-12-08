import { cleanup, configure, render } from '@testing-library/react'
import type { RenderResult } from '@testing-library/react'
import { afterEach } from 'vitest'
import { useMemo, useReducer } from 'react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { signedInRoutes } from '../AppRoutes'
import { AppLayout } from '../components/layout/AppLayout'
import { LayoutSlotsContext } from '../components/layout/LayoutSlots'
import type { LayoutSlots } from '../components/layout/LayoutSlots'
import { ToastProvider } from '../components/ui/Toast'
import { READY_NAV } from '../live/components/LiveLayoutSlots'
import { setDisplayHourCycle } from '../lib/time'
import { AppStateContext } from '../state/AppState'
import type { AppStateValue } from '../state/AppState'
import { reducer } from '../state/reducer'
import { SearchProvider } from '../state/SearchProvider'
import { activeTeam, prefsFor } from '../state/selectors'
import type { AppState } from '../types'
import { createSeedState } from './fixtures/seed'

// Lazy-loaded pages compile on first import, which is slow under coverage instrumentation.
configure({ asyncUtilTimeout: 15_000 })

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

/**
 * Holds the state a test starts from and the latest state the app produced, so a test can check what
 * a user's actions changed. Every test starts from fresh fixture data.
 */
export interface TestStore {
  readonly load: () => AppState
  readonly save: (state: AppState) => void
  readonly saved: () => AppState
}

export function memoryRepository(initial: AppState = createSeedState()): TestStore {
  let current = initial
  return { load: () => initial, save: (state) => { current = state }, saved: () => current }
}

/** The app's state provider without a server: the same reducer, starting from fixture data. */
function TestStateProvider({ store, children }: { readonly store: TestStore; readonly children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, store.load)
  store.save(state)
  const me = activeTeam(state)
  const prefs = prefsFor(state, me.id)
  setDisplayHourCycle(prefs.display.timeFormat === '12h' ? 'h12' : 'h23')
  const value = useMemo<AppStateValue>(() => ({ state, dispatch, me, prefs }), [state, me, prefs])
  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
}

const SLOTS: LayoutSlots = { nav: READY_NAV, account: null, topBar: null, footerNote: null, showRegister: false }

interface Options {
  readonly route?: string
  readonly repository?: TestStore
}

/** Renders arbitrary UI inside every provider the app uses, at a given route. */
export function renderWithProviders(ui: ReactNode, { route = '/dashboard', repository = memoryRepository() }: Options = {}): RenderResult {
  return render(
    <TestStateProvider store={repository}>
      <SearchProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={[route]}>
            <LayoutSlotsContext.Provider value={SLOTS}>{ui}</LayoutSlotsContext.Provider>
          </MemoryRouter>
        </ToastProvider>
      </SearchProvider>
    </TestStateProvider>,
  )
}

/** Renders a signed-in team's app at a route, with the same routes and layout as production. */
export function renderRoute(route: string, options: Omit<Options, 'route'> = {}): RenderResult {
  return renderWithProviders(<Routes><Route element={<AppLayout />}>{signedInRoutes()}</Route></Routes>, { ...options, route })
}
