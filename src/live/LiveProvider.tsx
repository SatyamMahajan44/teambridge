import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useToast } from '../components/ui/Toast'
import { setDisplayHourCycle } from '../lib/time'
import { DemoContext } from '../state/DemoProvider'
import type { DemoContextValue } from '../state/DemoProvider'
import { reducer } from '../state/reducer'
import type { Action } from '../state/actions'
import { activeTeam, prefsFor } from '../state/selectors'
import type { DemoState } from '../types'
import { planSync } from './diff'
import { EMPTY_SNAPSHOT, buildLiveState } from './snapshot'
import type { LocalSettings } from './snapshot'
import { supabase, supabaseBackend } from './supabase'
import { friendlyError, loadSnapshot, pushOps } from './sync'

export type LivePhase = 'loading' | 'signed-out' | 'needs-profile' | 'needs-team' | 'ready' | 'error'

export interface LiveSession {
  readonly phase: LivePhase
  readonly email?: string
  readonly error?: string
  /** Reloads everything from the server (after a change made outside the reducer, such as joining a team). */
  readonly reload: () => Promise<void>
  readonly signOut: () => Promise<void>
}

const LiveSessionContext = createContext<LiveSession | null>(null)
const REFRESH_MS = 20_000
const localKey = (userId: string) => `teambridge-live:${userId}`

function readLocal(userId: string): LocalSettings {
  try {
    const raw = window.localStorage.getItem(localKey(userId))
    return raw ? (JSON.parse(raw) as LocalSettings) : {}
  } catch {
    return {}
  }
}

function writeLocal(state: DemoState): void {
  if (!state.viewer) return
  const settings: LocalSettings = { activeTeamId: state.activeTeamId, organizerActive: state.organizerActive, prefs: state.prefs, savedTeams: state.savedTeams, savedRequests: state.savedRequests }
  try {
    window.localStorage.setItem(localKey(state.viewer.userId), JSON.stringify(settings))
  } catch {
    // Storage blocked: settings simply reset next visit.
  }
}

/**
 * Live mode state. The app's reducer still validates every action locally; each accepted change is
 * turned into database writes (planSync) that row-level security checks again on the server. The
 * view is refreshed from the server regularly and after any refused write.
 */
export function LiveProvider({ children }: { readonly children: ReactNode }) {
  const notify = useToast()
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [phase, setPhase] = useState<LivePhase>('loading')
  const [error, setError] = useState<string>()
  const [state, rawDispatch] = useReducer(reducer, undefined, () => buildLiveState(EMPTY_SNAPSHOT('')))
  const revision = useRef(0)
  const request = useRef(0)
  const identity = useRef<string | undefined>(undefined)
  const dispatch = useCallback((action: Action) => {
    revision.current += 1
    rawDispatch(action)
  }, [])
  const synced = useRef<DemoState>(state)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const pending = useRef(0)
  const needsReload = useRef(false)
  const backend = useMemo(() => supabaseBackend(), [])
  const userId = session?.user.id

  useEffect(() => {
    const auth = supabase().auth
    let active = true
    let authChanged = false
    auth.getSession().then(({ data, error: authError }) => {
      if (!active || authChanged) return
      if (authError) {
        setError('Your session could not be loaded. Please sign in again.')
        setPhase('error')
        return
      }
      identity.current = data.session?.user.id
      setSession(data.session)
    }).catch(() => {
      if (active && !authChanged) {
        setError('Your session could not be loaded. Please refresh and try again.')
        setPhase('error')
      }
    })
    const { data } = auth.onAuthStateChange((_event, next) => {
      authChanged = true
      identity.current = next?.user.id
      setSession(next)
    })
    return () => { active = false; identity.current = undefined; data.subscription.unsubscribe() }
  }, [])

  const reload = useCallback(async () => {
    if (!userId) return
    const ticket = ++request.current
    const startedAt = revision.current
    try {
      const snap = await loadSnapshot(backend, userId)
      if (identity.current !== userId || ticket !== request.current || startedAt !== revision.current || pending.current > 0) return
      if (!snap.profile) return setPhase('needs-profile')
      const fresh = buildLiveState(snap, readLocal(userId))
      synced.current = fresh
      rawDispatch({ type: 'reset', state: fresh })
      setPhase(fresh.accountIds.length === 0 ? 'needs-team' : 'ready')
      setError(undefined)
    } catch (e) {
      if (identity.current !== userId || ticket !== request.current) return
      setError(friendlyError(e instanceof Error ? e.message : String(e)))
      setPhase((p) => (p === 'loading' ? 'error' : p))
    }
  }, [backend, userId])

  const sessionLoaded = session !== undefined
  useEffect(() => {
    if (!sessionLoaded) return
    if (!userId) {
      setPhase('signed-out')
      const empty = buildLiveState(EMPTY_SNAPSHOT(''))
      synced.current = empty
      rawDispatch({ type: 'reset', state: empty })
      return
    }
    setPhase('loading')
    void reload()
  }, [sessionLoaded, userId, reload])

  // Push each accepted change. The plan is taken against the last state already sent, so quick
  // successive changes never send the same write twice.
  useEffect(() => {
    writeLocal(state)
    if (!userId || state === synced.current || state.viewer?.userId !== userId) return
    const ops = planSync(synced.current, state)
    synced.current = state
    if (ops.length === 0) return
    pending.current += 1
    queue.current = queue.current.then(async () => {
      try {
        if (identity.current !== userId) return
        const result = await pushOps(backend, ops, () => identity.current === userId)
        if (identity.current !== userId) return
        if (result.failed.length > 0) {
          notify('Not saved', friendlyError(result.failed[0].message))
          needsReload.current = true
        } else if (ops.some((o) => o.table === 'teams' && o.kind === 'insert')) {
          needsReload.current = true
        }
      } finally {
        pending.current -= 1
        if (pending.current === 0 && needsReload.current) {
          needsReload.current = false
          await reload()
        }
      }
    })
  }, [state, userId, backend, notify, reload])

  // Keep the view current: other teams' replies arrive on refresh, on focus and every 20 seconds.
  useEffect(() => {
    if (!userId) return
    const refresh = () => { if (pending.current === 0 && document.visibilityState === 'visible') void reload() }
    const timer = window.setInterval(refresh, REFRESH_MS)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [userId, reload])

  const signOut = useCallback(async () => {
    await supabase().auth.signOut()
  }, [])

  const me = activeTeam(state)
  const prefs = prefsFor(state, me?.id ?? '')
  setDisplayHourCycle(prefs.display.timeFormat === '12h' ? 'h12' : 'h23')

  const demoValue = useMemo<DemoContextValue>(() => ({ state, dispatch, me, prefs, persisted: true, resetDemo: () => void reload() }), [state, dispatch, me, prefs, reload])
  const liveValue = useMemo<LiveSession>(() => ({ phase, email: session?.user.email, error, reload, signOut }), [phase, session, error, reload, signOut])

  return (
    <LiveSessionContext.Provider value={liveValue}>
      <DemoContext.Provider value={demoValue}>{children}</DemoContext.Provider>
    </LiveSessionContext.Provider>
  )
}

/** Live session details, or null in the demo. */
// eslint-disable-next-line react-refresh/only-export-components
export function useLiveSession(): LiveSession | null {
  return useContext(LiveSessionContext)
}
