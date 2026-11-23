import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useDemo } from '../../state/DemoProvider'
import { findTeam } from '../../state/selectors'
import { Icon } from '../ui/Icon'
import { useToast } from '../ui/Toast'

export function TeamMonogram({ name, className = 'size-8 text-xs' }: { readonly name: string; readonly className?: string }) {
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-lg bg-inverse font-semibold text-on-inverse ${className}`}>
      {initials}
    </span>
  )
}

export function AccountSwitcher({ compact = false }: { readonly compact?: boolean }) {
  const { state, me, dispatch } = useDemo()
  const notify = useToast()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const goOrganizer = () => {
    dispatch({ type: 'setOrganizer', active: true })
    setOpen(false)
    navigate('/organizer')
    notify('Organizer demo role', 'You can now review workshop proposals and reports. There is no sign-in.')
  }

  const switchTo = (id: string) => {
    dispatch({ type: 'switchAccount', teamId: id })
    setOpen(false)
    const team = findTeam(state, id)
    if (team && id !== me.id) notify(`Now viewing as ${team.name}`, 'Demo account switched. No sign-in involved.')
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={state.organizerActive ? 'Demo role: Organizer' : `Demo account: ${me.name}`}
        className="flex h-10 items-center gap-2 rounded-lg border border-line-strong bg-card pr-2.5 pl-1.5 text-left hover:border-ink/40"
      >
        {state.organizerActive ? <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-lg bg-accent text-on-accent"><Icon name="shield" className="size-4" /></span> : <TeamMonogram name={me.name} className="size-7 text-[11px]" />}
        <span className={`min-w-0 leading-tight ${compact ? 'hidden xl:block' : ''}`}>
          <span className="block text-[11px] text-muted">{state.organizerActive ? 'Demo role' : 'Demo account'}</span>
          <span className="block max-w-36 truncate text-[13px] font-semibold text-ink">{state.organizerActive ? 'Organizer' : me.name}</span>
        </span>
        <Icon name="chevronDown" className="size-4 text-muted" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 max-h-[70vh] w-72 max-w-[calc(100vw-2rem)] animate-fade-up overflow-y-auto rounded-xl border border-line bg-card p-1.5 shadow-lift">
          <p className="px-2.5 pt-1.5 pb-2 text-[12px] text-muted">Switch between demo accounts to show both sides of a connection. There is no real sign-in.</p>
          {[...state.accountIds, ...state.teams.filter((t) => t.kind === 'demo' && !state.accountIds.includes(t.id)).map((t) => t.id)].map((id) => {
            const team = findTeam(state, id)
            if (!team) return null
            const active = id === me.id && !state.organizerActive
            return (
              <button
                key={id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => switchTo(id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm ${active ? 'bg-sand' : 'hover:bg-sand/70'}`}
              >
                <TeamMonogram name={team.name} className="size-7 text-[11px]" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{team.name}</span>
                  <span className="block text-[12px] text-muted">{team.kind === 'founding' ? 'Founding team account' : team.kind === 'demo' ? 'Fictional demo team' : 'Team you registered in this demo'}</span>
                </span>
                {active && <Icon name="check" className="size-4 text-accent" />}
              </button>
            )
          })}
          <button type="button" role="menuitemradio" aria-checked={state.organizerActive} onClick={goOrganizer} className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm ${state.organizerActive ? 'bg-sand' : 'hover:bg-sand/70'}`}>
            <span aria-hidden="true" className="grid size-7 place-items-center rounded-lg bg-accent text-on-accent"><Icon name="shield" className="size-4" /></span>
            <span className="min-w-0 flex-1"><span className="block font-medium text-ink">Platform organizer</span><span className="block text-[12px] text-muted">Demo role: approve workshops, review reports</span></span>
            {state.organizerActive && <Icon name="check" className="size-4 text-accent" />}
          </button>
          <div className="mt-1 border-t border-line pt-1">
            <Link to="/preferences" role="menuitem" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-ink-soft hover:bg-sand/70"><Icon name="settings" /> Preferences</Link>
            <Link to="/digest" role="menuitem" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-ink-soft hover:bg-sand/70"><Icon name="mail" /> Digest</Link>
            <Link to="/settings" role="menuitem" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-ink-soft hover:bg-sand/70"><Icon name="users" /> Team workspace</Link>
            <Link to="/register" role="menuitem" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-accent hover:bg-accent-soft"><Icon name="plus" /> Register another demo team</Link>
          </div>
        </div>
      )}
    </div>
  )
}
