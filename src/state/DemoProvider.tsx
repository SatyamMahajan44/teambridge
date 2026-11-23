import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from 'react'
import type { ReactNode } from 'react'
import { localRepository } from '../data/repository'
import type { DemoRepository } from '../data/repository'
import { setDisplayHourCycle } from '../lib/time'
import type { DemoState, IndividualPrefs, Team } from '../types'
import { reducer } from './reducer'
import type { Action } from './reducer'
import { activeTeam, prefsFor } from './selectors'

export interface DemoContextValue {
  readonly state: DemoState
  readonly dispatch: (action: Action) => void
  readonly me: Team
  readonly prefs: IndividualPrefs
  /** False when the browser blocks storage, so changes will not survive a refresh. */
  readonly persisted: boolean
  readonly resetDemo: () => void
}

// eslint-disable-next-line react-refresh/only-export-components
export const DemoContext = createContext<DemoContextValue | null>(null)
const TICK_MS = 60_000

export function DemoProvider({ children, repository = localRepository }: { readonly children: ReactNode; readonly repository?: DemoRepository }) {
  const [state, dispatch] = useReducer(reducer, undefined, () => repository.load())
  const [persisted, setPersisted] = useState(true)
  const me = activeTeam(state)
  const prefs = prefsFor(state, me.id)

  // Display preference: 24-hour or 12-hour clock for every formatted time on screen.
  setDisplayHourCycle(prefs.display.timeFormat === '12h' ? 'h12' : 'h23')

  useEffect(() => {
    setPersisted(repository.save(state))
  }, [state, repository])

  // Expire unanswered requests when the app opens and while it stays open.
  useEffect(() => {
    const tick = () => dispatch({ type: 'tick', now: new Date().toISOString() })
    tick()
    const timer = window.setInterval(tick, TICK_MS)
    return () => window.clearInterval(timer)
  }, [])

  const resetDemo = useCallback(() => {
    dispatch({ type: 'reset', state: repository.reset() })
  }, [repository])

  const value = useMemo<DemoContextValue>(() => ({ state, dispatch, me, prefs, persisted, resetDemo }), [state, me, prefs, persisted, resetDemo])

  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useDemo(): DemoContextValue {
  const ctx = useContext(DemoContext)
  if (!ctx) throw new Error('useDemo must be used inside <DemoProvider>')
  return ctx
}
