import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { parseBody } from '../../lib/links'
import { relativeTime } from '../../lib/time'
import { useAppState } from '../../state/AppState'
import { conversationsFor, findTeam, lastMessage, otherTeam, unreadCount } from '../../state/selectors'
import type { Message } from '../../types'
import { TeamMonogram } from '../ui/TeamMonogram'
import { Icon } from '../ui/Icon'

function preview(body: string): string {
  return parseBody(body)
    .map((p) => (p.type === 'text' ? p.text : p.type === 'code' ? `[${p.language} code]` : '[link]'))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** "You" only for the viewer's own message; a teammate's is the team's. */
function sentBy(m: Message, teamId: string, userId: string | undefined): string {
  if (m.kind === 'system' || m.senderTeamId !== teamId) return ''
  return m.senderUserId === undefined || m.senderUserId === userId ? 'You: ' : 'Your team: '
}

export function ConversationList({ activeId }: { readonly activeId?: string }) {
  const { state, me } = useAppState()
  const [query, setQuery] = useState('')
  const items = useMemo(() => {
    const q = query.trim().toLowerCase()
    return conversationsFor(state, me.id).filter((c) => {
      if (!q) return true
      const team = findTeam(state, otherTeam(c, me.id))
      const last = lastMessage(state, c.id)
      return `${team?.name ?? ''} ${team?.city ?? ''} ${last?.body ?? ''}`.toLowerCase().includes(q)
    })
  }, [state, me.id, query])

  return (
    <nav aria-label="Conversations" className="flex min-h-0 flex-col rounded-2xl border border-line bg-card shadow-card">
      <div className="border-b border-line p-3">
        <label className="relative block">
          <span className="sr-only">Search conversations</span>
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search teams and messages" className="h-9 w-full rounded-lg border border-line-strong bg-card pr-3 pl-9 text-sm focus:border-ink focus:outline-none" />
        </label>
      </div>
      {items.length === 0 ? (
        <p className="p-5 text-sm text-muted">{query ? 'No conversation matches your search.' : 'No conversations yet. Message a team from its profile, or request a connection.'}</p>
      ) : (
        <ul className="divide-y divide-line overflow-y-auto">
          {items.map((c) => {
            const team = findTeam(state, otherTeam(c, me.id))
            const last = lastMessage(state, c.id)
            const unread = unreadCount(state, c, me.id)
            const waiting = c.status === 'request' && c.requestedBy === me.id
            const incoming = c.status === 'request' && c.requestedBy !== me.id
            return (
              <li key={c.id}>
                <Link to={`/messages/${c.id}`} aria-current={c.id === activeId ? 'page' : undefined} className={`flex gap-3 px-3.5 py-3 transition-colors hover:bg-sand/60 ${c.id === activeId ? 'bg-accent-soft/70 shadow-[inset_3px_0_0_var(--color-accent)] hover:bg-accent-soft' : ''}`}>
                  <TeamMonogram name={team?.name ?? '?'} className="size-10 text-sm" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={`truncate text-[15px] ${unread > 0 ? 'font-medium text-ink' : 'font-medium text-ink'}`}>{team?.name ?? 'Unknown team'}</span>
                      {last && <span className="shrink-0 text-xs text-muted">{relativeTime(last.createdAt)}</span>}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs">
                      {incoming && <span className="rounded bg-warn-soft px-1.5 font-medium text-warn">Wants to chat</span>}
                      {waiting && <span className="rounded bg-sand px-1.5 font-medium text-muted">Waiting for reply</span>}
                      {c.status === 'blocked' && <span className="rounded bg-sand px-1.5 font-medium text-muted">Blocked</span>}
                      {c.connectionId && c.status === 'active' && <span className="rounded bg-ok-soft px-1.5 font-medium text-ok">Connected</span>}
                    </span>
                    <span className={`mt-0.5 block truncate text-[13px] ${unread > 0 ? 'text-ink' : 'text-muted'}`}>{last ? `${sentBy(last, me.id, state.viewer?.userId)}${preview(last.body)}` : 'No messages'}</span>
                  </span>
                  {unread > 0 && <span className="shrink-0 self-center text-[13px] font-medium text-accent-strong tabular-nums" aria-label={`${unread} unread`}>{unread}</span>}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </nav>
  )
}
