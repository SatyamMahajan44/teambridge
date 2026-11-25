import { createContext, useContext } from 'react'
import type { AppState, IndividualPrefs, Team } from '../types'
import type { Action } from './reducer'

/** What every screen reads: the signed-in team's view of TeamBridge, and the way to change it. */
export interface AppStateValue {
  readonly state: AppState
  readonly dispatch: (action: Action) => void
  readonly me: Team
  readonly prefs: IndividualPrefs
}

export const AppStateContext = createContext<AppStateValue | null>(null)

export function useAppState(): AppStateValue {
  const ctx = useContext(AppStateContext)
  if (!ctx) throw new Error('useAppState must be used inside the app state provider')
  return ctx
}
