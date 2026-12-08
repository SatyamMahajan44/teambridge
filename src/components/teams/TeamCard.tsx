import { Link } from 'react-router-dom'
import type { MatchResult } from '../../lib/matching'
import { topReasons } from '../../lib/matching'
import { useAppState } from '../../state/AppState'
import { canRequest, conversationBetween, listFor, openConnectionWith, findTeam } from '../../state/selectors'
import { TeamMonogram } from '../ui/TeamMonogram'
import { Button } from '../ui/Button'
import { Tag } from '../ui/Chips'
import { OverlapStrip } from './OverlapStrip'
import { Icon } from '../ui/Icon'
import { TeamBadge } from '../ui/Layout'
import { useToast } from '../ui/Toast'
import { zoneCity } from '../ui/Times'
import { CapacityPill, MatchReasons, SkillTags, availabilityLabel, locationLabel, programmingLabel } from './TeamBits'

interface TeamCardProps {
  readonly match: MatchResult
  readonly onRequest: (teamId: string) => void
  readonly reasonLimit?: number
}

export function SaveTeamButton({ teamId, size = 'sm' }: { readonly teamId: string; readonly size?: 'sm' | 'md' }) {
  const { state, dispatch } = useAppState()
  const notify = useToast()
  const saved = listFor(state.savedTeams, state.activeTeamId).includes(teamId)
  return (
    <Button
      variant="secondary"
      size={size}
      aria-pressed={saved}
      onClick={() => {
        dispatch({ type: 'toggleSavedTeam', teamId })
        notify(saved ? 'Removed from saved teams' : 'Team saved', saved ? undefined : 'Find it under Saved teams in your dashboard.')
      }}
    >
      <Icon name="bookmark" className={`size-4 ${saved ? 'fill-current text-accent' : ''}`} />
      {saved ? 'Saved' : 'Save'}
    </Button>
  )
}

export function RequestButton({ teamId, onRequest, size = 'sm', variant = 'primary' }: { readonly teamId: string; readonly onRequest: (id: string) => void; readonly size?: 'sm' | 'md'; readonly variant?: 'primary' | 'secondary' }) {
  const { state } = useAppState()
  const existing = openConnectionWith(state, teamId)
  if (existing) {
    return (
      <Link to={`/dashboard#${existing.status === 'active' ? 'active' : existing.toTeamId === state.activeTeamId ? 'incoming' : 'outgoing'}`} className={`inline-flex items-center gap-1.5 rounded-lg bg-sand px-3 text-sm font-medium text-ink-soft ring-1 ring-line ring-inset transition-colors hover:text-ink ${size === 'sm' ? 'h-8' : 'h-10'}`} title="You already have an open request or connection with this team">
        <Icon name="clock" /> {existing.status === 'active' ? 'Connected' : 'Request pending'}
      </Link>
    )
  }
  const check = canRequest(state, state.activeTeamId, teamId, 'one-time')
  const recurring = canRequest(state, state.activeTeamId, teamId, 'recurring')
  if (!check.ok && !recurring.ok) {
    // The label itself carries the reason when it is about our own team: phones have no hover.
    const verification = findTeam(state, state.activeTeamId)?.verification
    const label = verification === 'pending' ? 'Awaiting verification' : verification === 'suspended' ? 'Team suspended' : 'Not available'
    return <Button size={size} variant="secondary" disabled title={check.reason}>{label}</Button>
  }
  return (
    <Button size={size} variant={variant} onClick={() => onRequest(teamId)}>
      Request connection
    </Button>
  )
}

/** Opens the existing conversation with a team, or starts a conversation request. */
export function MessageLink({ teamId, size = 'sm' }: { readonly teamId: string; readonly size?: 'sm' | 'md' }) {
  const { state, me } = useAppState()
  const convo = conversationBetween(state, me.id, teamId)
  const to = convo && convo.status !== 'declined' ? `/messages/${convo.id}` : `/messages/new/${teamId}`
  return (
    <Link to={to} className={`inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-card px-3 text-sm font-medium text-ink hover:border-ink/40 hover:bg-sand/60 ${size === 'sm' ? 'h-8' : 'h-10'}`}>
      <Icon name="message" className="size-4" /> Message
    </Link>
  )
}

export function TeamCard({ match, onRequest, reasonLimit = 4 }: TeamCardProps) {
  const { team } = match
  const { me } = useAppState()
  return (
    <article className="group flex flex-col rounded-2xl border border-line bg-card p-5 shadow-card transition-[box-shadow,border-color] duration-200 hover:border-line-strong hover:shadow-lift">
      <div className="flex items-start gap-3">
        <TeamMonogram name={team.name} className="size-10 text-sm" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-lg leading-tight font-medium">
              <Link to={`/teams/${team.id}`} className="hover:text-accent">
                {team.name}
              </Link>
            </h3>
            <TeamBadge kind={team.kind} verification={team.verification} />
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted">
            {team.number ? <span>#{team.number}</span> : <span>Team # not listed</span>}
            <span aria-hidden="true">·</span>
            <Icon name="pin" className="size-3.5" />
            {locationLabel(team)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <Tag tone="outline">{team.experience === 'rookie' ? 'Rookie' : team.experience === 'veteran' ? 'Veteran' : 'Developing'}</Tag>
        <Tag tone="outline">
          <Icon name="globe" className="size-3" /> {team.languages.join(', ')}
        </Tag>
        <Tag tone="outline">
          <Icon name="code" className="size-3" /> {programmingLabel(team)}
        </Tag>
      </div>

      <dl className="mt-4 grid gap-3 text-sm">
        <div>
          <dt className="mb-1 text-xs font-medium text-muted">Can help with</dt>
          <dd><SkillTags skills={team.offers} limit={4} /></dd>
        </div>
        <div>
          <dt className="mb-1 text-xs font-medium text-muted">Looking for help with</dt>
          <dd><SkillTags skills={team.needs} tone="outline" limit={3} /></dd>
        </div>
      </dl>

      <div className="mt-4 space-y-1">
        <CapacityPill team={team} />
        <p className="flex items-center gap-1.5 text-[13px] text-muted">
          <Icon name="calendar" className="size-3.5" /> {availabilityLabel(team)} <span className="text-muted">({zoneCity(team.timeZone)} time)</span>
        </p>
      </div>

      {(match.reasons.length > 0 || match.cautions.length > 0) && (
        <div className="mt-4 rounded-xl bg-paper px-3.5 py-3">
          <p className="mb-1.5 text-xs font-medium text-muted">Why this team</p>
          <MatchReasons reasons={topReasons(match, reasonLimit)} cautions={match.cautions.slice(0, 2)} compact />
          {match.overlap.next && <OverlapStrip slot={match.overlap.next} timeZone={me.timeZone} className="mt-3" />}
        </div>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
        <RequestButton teamId={team.id} onRequest={onRequest} variant="secondary" />
        <SaveTeamButton teamId={team.id} />
        <MessageLink teamId={team.id} />
        <Link to={`/teams/${team.id}`} className="ml-auto inline-flex items-center gap-1 text-sm font-medium link">
          View profile <Icon name="arrowRight" className="size-3.5" />
        </Link>
      </div>
    </article>
  )
}
