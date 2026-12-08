import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useToast } from '../components/ui/Toast'
import { SITE } from '../config/site'
import { setDisplayHourCycle } from '../lib/time'
import { AppStateContext } from '../state/AppState'
import type { AppStateValue } from '../state/AppState'
import { reducer } from '../state/reducer'
import { activeTeam, prefsFor } from '../state/selectors'
import type { AppState } from '../types'
import { planSync } from './diff'
import { FRESH_MS, coalesce, refreshDue } from './refresh'
import { EMPTY_SNAPSHOT, buildLiveState } from './snapshot'
import type { LocalSettings } from './snapshot'
import { supabase, supabaseBackend } from './supabase'
import { friendlyError, loadSnapshot, pushOps } from './sync'

export type LivePhase = 'loading' | 'signed-out' | 'needs-profile' | 'needs-policies' | 'needs-team' | 'ready' | 'error'

export interface LiveSession {
  readonly phase: LivePhase
  readonly email?: string
  readonly error?: string
  /** Reloads everything from the server (after a change made outside the reducer, such as joining a team). */
  readonly reload: () => Promise<void>
  readonly signOut: () => Promise<void>
}

const LiveSessionContext = createContext<LiveSession | null>(null)
const TICK_MS = 5_000
const ACTIVITY = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart'] as const
const localKey = (userId: string) => `teambridge-live:${userId}`

function readLocal(userId: string): LocalSettings {
  try {
    const raw = window.localStorage.getItem(localKey(userId))
    return raw ? (JSON.parse(raw) as LocalSettings) : {}
  } catch {
    return {}
  }
}

function writeLocal(state: AppState): void {
  if (!state.viewer) return
  const settings: LocalSettings = { activeTeamId: state.activeTeamId, organizerActive: state.organizerActive, prefs: state.prefs, savedTeams: state.savedTeams, savedRequests: state.savedRequests, savedEvents: state.savedEvents }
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
  const [state, dispatch] = useReducer(reducer, undefined, () => buildLiveState(EMPTY_SNAPSHOT('')))
  const synced = useRef<AppState>(state)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const pending = useRef(0)
  const health = useRef({ lastRefreshAt: 0, failures: 0 })
  const backend = useMemo(() => supabaseBackend(), [])
  const userId = session?.user.id

  useEffect(() => {
    const auth = supabase().auth
    auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  const load = useCallback(async () => {
    if (!userId) return
    try {
      const snap = await loadSnapshot(backend, userId)
      health.current = { lastRefreshAt: Date.now(), failures: 0 }
      if (!snap.profile) return setPhase('needs-profile')
      if (snap.profile.policies_version !== SITE.policyVersion) return setPhase('needs-policies')
      const fresh = buildLiveState(snap, readLocal(userId))
      synced.current = fresh
      dispatch({ type: 'reset', state: fresh })
      setPhase(fresh.accountIds.length === 0 ? 'needs-team' : 'ready')
      setError(undefined)
    } catch (e) {
      health.current = { lastRefreshAt: Date.now(), failures: health.current.failures + 1 }
      setError(friendlyError(e instanceof Error ? e.message : String(e)))
      setPhase((p) => (p === 'loading' ? 'error' : p))
    }
  }, [backend, userId])
  const reload = useMemo(() => coalesce(load), [load])

  // Supabase hands over a new session object on every token refresh and tab focus. Only a change of
  // who is signed in restarts loading; otherwise half-filled forms would unmount and lose their input.
  const signedIn = session === undefined ? undefined : session !== null

  useEffect(() => {
    if (signedIn === undefined) return
    if (!signedIn) {
      setPhase('signed-out')
      const empty = buildLiveState(EMPTY_SNAPSHOT(''))
      synced.current = empty
      dispatch({ type: 'reset', state: empty })
      return
    }
    setPhase('loading')
    void reload()
  }, [signedIn, reload])

  // Push each accepted change. The plan is taken against the last state already sent, so quick
  // successive changes never send the same write twice.
  useEffect(() => {
    writeLocal(state)
    if (!userId || state === synced.current || !state.viewer) return
    const ops = planSync(synced.current, state)
    synced.current = state
    if (ops.length === 0) return
    pending.current += 1
    queue.current = queue.current.then(async () => {
      const result = await pushOps(backend, ops)
      pending.current -= 1
      if (result.failed.length > 0) {
        notify('Not saved', friendlyError(result.failed[0].message))
        await reload()
      } else if (ops.some((o) => o.table === 'teams' && o.kind === 'insert')) {
        await reload()
      }
    })
  }, [state, userId, backend, notify, reload])

  // Keep the view current: other teams' replies arrive on refresh while the page is in use, and
  // when the person comes back to it. See refresh.ts for the limits that protect the server.
  useEffect(() => {
    if (!userId) return
    let lastActiveAt = Date.now()
    const ready = () => pending.current === 0 && document.visibilityState === 'visible' && !reload.busy()
    const tick = () => { if (ready() && refreshDue({ now: Date.now(), lastActiveAt, ...health.current })) void reload() }
    const comeBack = () => { lastActiveAt = Date.now(); if (ready() && Date.now() - health.current.lastRefreshAt >= FRESH_MS) void reload() }
    const active = () => {
      const wasAway = !refreshDue({ now: Date.now(), lastRefreshAt: 0, lastActiveAt, failures: 0 })
      lastActiveAt = Date.now()
      if (wasAway) comeBack()
    }
    const timer = window.setInterval(tick, TICK_MS)
    window.addEventListener('focus', comeBack)
    ACTIVITY.forEach((name) => window.addEventListener(name, active, { passive: true, capture: true }))
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', comeBack)
      ACTIVITY.forEach((name) => window.removeEventListener(name, active, { capture: true }))
    }
  }, [userId, reload])

  const signOut = useCallback(async () => {
    await supabase().auth.signOut()
  }, [])

  const me = activeTeam(state)
  const prefs = prefsFor(state, me?.id ?? '')
  setDisplayHourCycle(prefs.display.timeFormat === '12h' ? 'h12' : 'h23')

  const appValue = useMemo<AppStateValue>(() => ({ state, dispatch, me, prefs }), [state, me, prefs])
  const email = session?.user.email
  const liveValue = useMemo<LiveSession>(() => ({ phase, email, error, reload, signOut }), [phase, email, error, reload, signOut])

  return (
    <LiveSessionContext.Provider value={liveValue}>
      <AppStateContext.Provider value={appValue}>{children}</AppStateContext.Provider>
    </LiveSessionContext.Provider>
  )
}

/** Sign-in state, or null outside the provider. */
// eslint-disable-next-line react-refresh/only-export-components
export function useLiveSession(): LiveSession | null {
  return useContext(LiveSessionContext)
}
