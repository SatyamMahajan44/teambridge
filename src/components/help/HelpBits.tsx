import { Link } from 'react-router-dom'
import { HELP_CATEGORIES, MODES, labelOf } from '../../data/options'
import { relativeTime } from '../../lib/time'
import { useDemo } from '../../state/DemoProvider'
import { findTeam, listFor } from '../../state/selectors'
import type { HelpRequest } from '../../types'
import { HelpStatusBadge } from '../ui/StatusTag'
import { Tag } from '../ui/Chips'
import { Icon } from '../ui/Icon'

export const StatusBadge = HelpStatusBadge

export function SaveRequestButton({ requestId }: { readonly requestId: string }) {
  const { state, dispatch } = useDemo()
  const saved = listFor(state.savedRequests, state.activeTeamId).includes(requestId)
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? 'Remove from saved requests' : 'Save request'}
      title={saved ? 'Saved' : 'Save request'}
      onClick={(e) => {
        e.preventDefault()
        dispatch({ type: 'toggleSavedRequest', requestId })
      }}
      className={`relative z-10 grid size-8 place-items-center rounded-lg border ${saved ? 'border-accent-line bg-accent-soft text-accent' : 'border-line text-muted hover:border-line-strong hover:text-ink'}`}
    >
      <Icon name="bookmark" className={`size-4 ${saved ? 'fill-current' : ''}`} />
    </button>
  )
}

export function HelpRequestCard({ request, compact = false }: { readonly request: HelpRequest; readonly compact?: boolean }) {
  const { state } = useDemo()
  const team = findTeam(state, request.teamId)
  const offers = state.helpResponses.filter((r) => r.requestId === request.id).length
  const mine = request.teamId === state.activeTeamId
  return (
    <article className="group relative rounded-2xl border border-line bg-card p-5 shadow-card transition-[box-shadow,border-color] hover:border-line-strong hover:shadow-lift">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={request.status} />
          <Tag>{labelOf(HELP_CATEGORIES, request.category)}</Tag>
          {mine && <Tag tone="accent">Your request</Tag>}
        </div>
        {!compact && <SaveRequestButton requestId={request.id} />}
      </div>
      <h3 className="mt-3 text-[17px] leading-snug font-semibold">
        <Link to={`/help/${request.id}`} className="after:absolute after:inset-0 after:rounded-2xl group-hover:text-accent">
          {request.title}
        </Link>
      </h3>
      {!compact && <p className="mt-1.5 line-clamp-2 text-sm text-ink-soft">{request.description}</p>}
      <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
        <span className="font-medium text-ink-soft">{team?.name ?? 'Unknown team'}</span>
        {team?.kind === 'demo' && <span>(demo)</span>}
        <span aria-hidden="true">·</span>
        <span>{relativeTime(request.createdAt)}</span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1"><Icon name="globe" className="size-3.5" />{request.language}</span>
        <span aria-hidden="true">·</span>
        <span>{labelOf(MODES, request.mode)}</span>
        {offers > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1"><Icon name="message" className="size-3.5" />{offers} {offers === 1 ? 'reply' : 'replies'}</span>
          </>
        )}
      </p>
    </article>
  )
}
