import { Link } from 'react-router-dom'
import { letterDate } from '../../lib/letterDraft'
import { relativeTime } from '../../lib/time'
import { useAppState } from '../../state/AppState'
import { CATEGORY_LABELS, CONDITION_LABELS, HANDOVER_LABELS, needHref, offerHref, REQUEST_STATUS } from '../../state/community/selectors'
import type { PartsNeed, PartsOffer, PartsRequestStatus } from '../../state/community/types'
import { conversationBetween, findTeam } from '../../state/selectors'
import { Tag } from '../ui/Chips'
import { Icon } from '../ui/Icon'
import { TeamMonogram } from '../ui/TeamMonogram'

export function RequestTag({ status }: { readonly status: PartsRequestStatus }) {
  const [label, tone] = REQUEST_STATUS[status]
  return <Tag tone={tone}>{status === 'requested' && <Icon name="clock" className="size-3" />}{status === 'received' && <Icon name="check" className="size-3" />}{label}</Tag>
}

/** Whole-card link to listed parts, in the same shape as other cards in Collaborate. */
export function OfferCard({ offer }: { readonly offer: PartsOffer }) {
  const { state, me } = useAppState()
  const team = findTeam(state, offer.teamId)
  const own = offer.teamId === me.id
  return (
    <article className="group relative flex min-w-0 flex-col rounded-2xl border border-line bg-card p-5 shadow-card transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift focus-within:border-line-strong">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Tag>{CATEGORY_LABELS[offer.category]}</Tag>
        {offer.forNeedId && <Tag tone="outline">Offered for a posted need</Tag>}
        {offer.status === 'withdrawn' && <Tag>Withdrawn</Tag>}
      </div>
      <h3 className="text-lg font-medium text-ink">
        <Link to={offerHref(offer.id)} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none">{offer.name}</Link>
      </h3>
      <p className="mt-1 text-sm text-muted">{CONDITION_LABELS[offer.condition]} · {HANDOVER_LABELS[offer.handover]}</p>
      {offer.details && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink-soft">{offer.details}</p>}
      <div className="mt-auto flex items-center justify-between gap-3 pt-4 text-[13px] text-muted">
        <span className="flex min-w-0 items-center gap-2"><TeamMonogram name={team?.name ?? '?'} className="size-6 text-[10px]" /><span className="truncate">{own ? 'Your team' : team?.name} · {offer.area}</span></span>
        <span className="shrink-0 tabular-nums"><span className="font-medium text-ink">{offer.available}</span> of {offer.quantity} available</span>
      </div>
    </article>
  )
}

export function NeedCard({ need }: { readonly need: PartsNeed }) {
  const { state, me } = useAppState()
  const team = findTeam(state, need.teamId)
  return (
    <article className="group relative flex min-w-0 flex-col rounded-2xl border border-line bg-card p-5 shadow-card transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift focus-within:border-line-strong">
      <div className="mb-3 flex flex-wrap items-center gap-2"><Tag>{CATEGORY_LABELS[need.category]}</Tag>{need.status !== 'open' && <Tag tone="ok">{need.status === 'met' ? 'Met' : 'Closed'}</Tag>}</div>
      <h3 className="text-lg font-medium text-ink">
        <Link to={needHref(need.id)} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none">{need.quantity} × {need.title}</Link>
      </h3>
      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink-soft">{need.purpose}</p>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4 text-[13px] text-muted">
        <span className="flex min-w-0 items-center gap-2"><TeamMonogram name={team?.name ?? '?'} className="size-6 text-[10px]" /><span className="truncate">{need.teamId === me.id ? 'Your team' : team?.name} · {team?.city}</span></span>
        <span>{need.neededBy ? `Needed by ${letterDate(need.neededBy)}` : `Posted ${relativeTime(need.createdAt)}`}</span>
      </div>
    </article>
  )
}

/** Link to the conversation between two teams, or to start one. */
export function MessageTeamLink({ teamId, label }: { readonly teamId: string; readonly label?: string }) {
  const { state, me } = useAppState()
  const convo = conversationBetween(state, me.id, teamId)
  return (
    <Link to={convo ? `/messages/${convo.id}` : `/messages/new/${teamId}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-card px-3 text-sm font-medium hover:border-ink/40 hover:bg-sand/60 pointer-coarse:h-10">
      <Icon name="message" className="size-4" /> {label ?? `Message ${findTeam(state, teamId)?.name ?? 'team'}`}
    </Link>
  )
}

const STEPS: readonly [string, string][] = [
  ['Teams list spare parts', 'Parts your team no longer uses, from motors to hex keys. Nothing is sold.'],
  ['Teams that need parts ask for them', 'Your situation goes privately to the coordinators. Contributing teams never see it.'],
  ['A coordinator approves', 'TeamBridge moderators allocate parts fairly, so they reach the teams that need them most.'],
  ['Teams arrange the handover', 'A conversation opens between the two teams. The receiving team confirms when the parts arrive.'],
]

export function HowPartsBankWorks() {
  return (
    <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {STEPS.map(([title, body], i) => (
        <li key={title} className="rounded-xl border border-line bg-card px-4 py-3.5">
          <p className="flex items-center gap-2 text-sm font-medium text-ink"><span className="grid size-6 place-items-center rounded-full bg-sand text-[13px] tabular-nums text-ink-soft">{i + 1}</span>{title}</p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{body}</p>
        </li>
      ))}
    </ol>
  )
}
