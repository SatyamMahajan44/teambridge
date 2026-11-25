import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { TeamMonogram } from '../../components/ui/TeamMonogram'
import { Icon } from '../../components/ui/Icon'
import { useAppState } from '../../state/AppState'
import { findTeam } from '../../state/selectors'
import { useLiveSession } from '../LiveProvider'

/** Signed-in account menu: switch between your own teams, moderation for moderators, sign out. */
export function LiveAccountMenu() {
  const { state, dispatch } = useAppState()
  const live = useLiveSession()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const viewer = state.viewer
  const active = findTeam(state, state.activeTeamId)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!rootRef.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  if (!live || live.phase === 'signed-out' || live.phase === 'loading') {
    return <Link to="/signin" className="inline-flex h-10 items-center rounded-lg border border-line-strong bg-card px-3 text-sm font-medium whitespace-nowrap hover:border-ink/50">Sign in</Link>
  }

  const item = 'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-sand/70'
  return (
    <div ref={rootRef} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label={`Account: ${viewer?.displayName ?? live.email ?? 'signed in'}`} onClick={() => setOpen((v) => !v)} className="flex h-10 items-center gap-2 rounded-lg border border-line-strong bg-card px-1.5 pr-2 hover:border-ink/50">
        <TeamMonogram name={active?.name ?? viewer?.displayName ?? '?'} className="size-7 text-[11px]" />
        <span className="hidden max-w-36 truncate text-[13px] font-medium sm:block">{state.organizerActive ? 'Moderation' : active?.name ?? viewer?.displayName}</span>
        <Icon name="chevron" className="size-4 text-muted" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-72 rounded-xl border border-line bg-card p-1.5 shadow-lift">
          <p className="px-2.5 pt-1.5 pb-1 text-xs text-muted">Signed in as {viewer?.displayName} · {live.email}</p>
          {state.accountIds.map((id) => (
            <button key={id} type="button" role="menuitemradio" aria-checked={id === state.activeTeamId && !state.organizerActive} className={item} onClick={() => { dispatch({ type: 'switchAccount', teamId: id }); setOpen(false) }}>
              <TeamMonogram name={findTeam(state, id)?.name ?? id} className="size-6 text-[11px]" />
              <span className="min-w-0 flex-1 truncate">{findTeam(state, id)?.name ?? id}</span>
              {id === state.activeTeamId && !state.organizerActive && <Icon name="check" className="size-4 text-accent" />}
            </button>
          ))}
          {viewer?.isModerator && (
            <button type="button" role="menuitem" className={item} onClick={() => { dispatch({ type: 'setOrganizer', active: true }); setOpen(false); navigate('/organizer') }}>
              <Icon name="shield" className="size-4" /> Moderation
            </button>
          )}
          <Link role="menuitem" to="/settings?tab=account" className={item} onClick={() => setOpen(false)}><Icon name="settings" className="size-4" /> Account and team settings</Link>
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); void live.signOut().then(() => navigate('/')) }}>
            <Icon name="user" className="size-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  )
}
