import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { defaultFiltersFor } from '../lib/filters'
import type { TeamFilters } from '../lib/filters'
import { EMPTY_FILTERS } from '../lib/filters'
import type { SearchIntent } from '../lib/nlSearch'
import type { Team } from '../types'

/**
 * Layer C of preferences: today's search. It lives in this browser tab (sessionStorage), is keyed per demo
 * account, and is never written to a team's saved defaults unless the person chooses "Save as defaults".
 */
export interface SearchState {
  readonly filters: TeamFilters
  /** True after "Explore beyond my preferences": saved defaults are not applied. */
  readonly beyond: boolean
  readonly intent: SearchIntent | null
}

const KEY = 'teambridge-temporary-search'

type Store = Readonly<Record<string, SearchState>>

function read(): Store {
  try {
    const raw = window.sessionStorage.getItem(KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const entries = Object.entries(parsed as Record<string, SearchState>).filter(([, v]) => v && typeof v === 'object' && v.filters && Array.isArray(v.filters.languages) && Array.isArray(v.filters.skills))
    return Object.fromEntries(entries.map(([k, v]) => [k, { ...v, filters: { ...EMPTY_FILTERS, ...v.filters } }]))
  } catch {
    return {}
  }
}

function write(store: Store): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(store))
  } catch {
    // Session storage unavailable: the search simply will not survive a refresh.
  }
}

interface Ctx {
  readonly store: Store
  readonly set: (teamId: string, next: SearchState) => void
  readonly clearAll: () => void
}

const SearchContext = createContext<Ctx | null>(null)

export function SearchProvider({ children }: { readonly children: ReactNode }) {
  const [store, setStore] = useState<Store>(read)
  const set = useCallback((teamId: string, next: SearchState) => {
    setStore((current) => {
      const updated = { ...current, [teamId]: next }
      write(updated)
      return updated
    })
  }, [])
  const clearAll = useCallback(() => {
    write({})
    setStore({})
  }, [])
  const value = useMemo(() => ({ store, set, clearAll }), [store, set, clearAll])
  return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTemporarySearch(team: Team): { readonly state: SearchState; readonly defaults: TeamFilters; readonly setState: (next: SearchState) => void; readonly reset: () => void } {
  const ctx = useContext(SearchContext)
  if (!ctx) throw new Error('useTemporarySearch must be used inside <SearchProvider>')
  const defaults = useMemo(() => defaultFiltersFor(team), [team])
  const state = ctx.store[team.id] ?? { filters: defaults, beyond: false, intent: null }
  const setState = useCallback((next: SearchState) => ctx.set(team.id, next), [ctx, team.id])
  const reset = useCallback(() => ctx.set(team.id, { filters: defaults, beyond: false, intent: null }), [ctx, team.id, defaults])
  return { state, defaults, setState, reset }
}

// eslint-disable-next-line react-refresh/only-export-components
export function useClearTemporarySearch(): () => void {
  const ctx = useContext(SearchContext)
  if (!ctx) throw new Error('useClearTemporarySearch must be used inside <SearchProvider>')
  return ctx.clearAll
}
