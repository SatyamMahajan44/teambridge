import { useState } from 'react'
import { Link } from 'react-router-dom'
import { communityApi, useCommunityCall } from '../../live/communityApi'
import { relativeTime } from '../../lib/time'
import { useAppState } from '../../state/AppState'
import { CATEGORY_LABELS, FUNDING_LABELS, needHref, offerFor, offerHref, partsReceivedBy, statementFor } from '../../state/community/selectors'
import type { PartsRequest } from '../../state/community/types'
import { findTeam } from '../../state/selectors'
import { Button } from '../ui/Button'
import { Tag } from '../ui/Chips'
import { TextArea, TextField } from '../ui/Field'
import { Icon } from '../ui/Icon'
import { Card, EmptyState, Notice } from '../ui/Layout'
import { Modal } from '../ui/Modal'
import { RequestTag } from './PartsBits'

type Decision = { readonly request: PartsRequest; readonly action: 'approve' | 'decline' | 'cancel' }
const TITLES = { approve: 'Approve parts', decline: 'Decline request', cancel: 'Cancel handover' } as const

function DecisionModal({ decision, onClose }: { readonly decision: Decision | null; readonly onClose: () => void }) {
  const { state } = useAppState()
  const { run, busy } = useCommunityCall()
  const [quantity, setQuantity] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState<string | null>(null)
  const key = decision ? `${decision.request.id}${decision.action}` : null
  if (decision && loaded !== key) {
    setLoaded(key)
    setQuantity(String(Math.min(decision.request.quantity, offerFor(state, decision.request.offerId)?.available ?? decision.request.quantity)))
    setNote('')
    setError('')
  }
  if (!decision) return null
  const { request, action } = decision
  const offer = offerFor(state, request.offerId)
  const team = findTeam(state, request.teamId)
  const submit = async () => {
    const n = Number(quantity)
    const most = Math.min(request.quantity, offer?.available ?? request.quantity)
    if (action === 'approve' && most < 1) return setError('None of these parts are left. Decline the request or cancel another handover first.')
    if (action === 'approve' && (!Number.isInteger(n) || n < 1 || n > most)) return setError(`Approve between 1 and ${most}: only ${offer?.available ?? 0} still available.`)
    if (action !== 'approve' && note.trim().length < 5) return setError('Add a short note. The team will see it.')
    const result = await run(() => communityApi.decide(request.id, action, action === 'approve' ? n : undefined, note),
      action === 'approve' ? 'Parts approved' : action === 'decline' ? 'Request declined' : 'Handover cancelled',
      action === 'approve' ? 'A conversation is open between the two teams for the handover.' : 'The team sees your note.')
    if (result.ok) onClose()
  }
  return (
    <Modal open onClose={onClose} title={TITLES[action]} description={`${request.quantity} × ${offer?.name ?? 'parts'} for ${team?.name ?? 'a team'}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant={action === 'approve' ? 'primary' : 'danger'} disabled={busy} onClick={() => void submit()}>{TITLES[action]}</Button></>}>
      <div className="space-y-4">
        {action === 'approve' && <TextField label="How many to give" type="number" inputMode="numeric" min={1} max={Math.min(request.quantity, offer?.available ?? request.quantity)} value={quantity} hint={`${offer?.available ?? 0} still available. You can give fewer than requested to spread parts across teams.`} onChange={(e) => setQuantity(e.target.value)} />}
        <TextArea label={action === 'approve' ? 'Note to the team' : 'Note to the team (required)'} optional={action === 'approve'} rows={3} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)}
          hint={action === 'cancel' ? 'Both teams see this note.' : 'Only the requesting team sees this note; the contributing team does not. Never mention another team’s situation.'} />
        {error && <p role="alert" className="text-[13px] font-medium text-danger">{error}</p>}
      </div>
    </Modal>
  )
}

function RequestCard({ r, onDecide }: { readonly r: PartsRequest; readonly onDecide: (d: Decision) => void }) {
  const { state } = useAppState()
  const offer = offerFor(state, r.offerId)
  const team = findTeam(state, r.teamId)
  const donor = offer ? findTeam(state, offer.teamId) : undefined
  const statement = statementFor(state, r.teamId)
  const received = partsReceivedBy(state, r.teamId)
  const need = r.needId ? state.community.needs.find((n) => n.id === r.needId) : undefined
  const competing = state.community.requests.filter((x) => x.offerId === r.offerId && x.status === 'requested' && x.id !== r.id).length
  return (
    <li><Card className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <RequestTag status={r.status} />
        {offer && <Tag tone="outline">{CATEGORY_LABELS[offer.category]}</Tag>}
        {team?.experience === 'rookie' && <Tag>Rookie team</Tag>}
        {r.status === 'requested' && competing > 0 && <Tag tone="warn"><Icon name="users" className="size-3" /> {competing} other {competing === 1 ? 'request' : 'requests'} for these parts</Tag>}
      </div>
      <h3 className="mt-2 text-lg font-medium">{r.quantity} × {offer ? <Link to={offerHref(offer.id)} className="hover:text-accent">{offer.name}</Link> : 'parts'}</h3>
      <p className="mt-0.5 text-[13px] text-muted">For {team?.name ?? 'a team'}{team?.number ? ` (#${team.number})` : ''}, {team?.city} · from {donor?.name ?? 'a team'} · {offer?.available ?? 0} of {offer?.quantity ?? 0} left · requested {relativeTime(r.createdAt)}</p>
      <dl className="mt-3 grid gap-3 text-sm md:grid-cols-2">
        <div><dt className="text-xs font-medium text-muted">What it is for</dt><dd className="mt-0.5 text-ink-soft">{r.purpose}</dd>{need && <dd className="mt-1 text-[13px]"><Link className="link" to={needHref(need.id)}>Posted need: {need.title}</Link></dd>}</div>
        <div className="rounded-lg border border-line bg-paper px-3 py-2">
          <dt className="flex items-center gap-1.5 text-xs font-medium text-muted"><Icon name="lock" className="size-3" /> Situation (coordinators only)</dt>
          <dd className="mt-0.5 font-medium">{statement ? FUNDING_LABELS[statement.funding] : 'Not given'}</dd>
          {statement && <dd className="mt-0.5 whitespace-pre-wrap text-ink-soft">{statement.details}</dd>}
          <dd className="mt-1 text-[13px] text-muted">{received === 0 ? 'Has not received parts before.' : `Has received ${received} ${received === 1 ? 'part' : 'parts'} through the Parts Bank.`}</dd>
        </div>
      </dl>
      {r.coordinatorNote && <p className="mt-2 text-[13px] text-muted">Note: {r.coordinatorNote}</p>}
      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
        {r.status === 'requested' && <>
          <Button size="sm" disabled={!offer || offer.available === 0} onClick={() => onDecide({ request: r, action: 'approve' })}><Icon name="check" /> Approve</Button>
          <Button size="sm" variant="danger" onClick={() => onDecide({ request: r, action: 'decline' })}>Decline</Button>
        </>}
        {r.status === 'approved' && <Button size="sm" variant="danger" onClick={() => onDecide({ request: r, action: 'cancel' })}>Cancel handover</Button>}
      </div>
    </Card></li>
  )
}

/** Moderation tab: Parts Bank coordinators allocate parts to the teams that need them most. */
export function PartsCoordination() {
  const { state } = useAppState()
  const [decision, setDecision] = useState<Decision | null>(null)
  const oldestFirst = (a: PartsRequest, b: PartsRequest) => a.createdAt.localeCompare(b.createdAt)
  // Requests for the same parts sit next to each other, so competing teams can be compared directly.
  const pending = state.community.requests.filter((r) => r.status === 'requested')
  const firstFor = (offerId: string) => pending.filter((r) => r.offerId === offerId).sort(oldestFirst)[0].createdAt
  const waiting = [...pending].sort((a, b) => firstFor(a.offerId).localeCompare(firstFor(b.offerId)) || a.offerId.localeCompare(b.offerId) || oldestFirst(a, b))
  const approved = state.community.requests.filter((r) => r.status === 'approved').sort(oldestFirst)
  const done = state.community.requests.filter((r) => r.status === 'received').length
  const listed = state.community.offers.filter((o) => o.status === 'listed' && o.available > 0).length
  const needs = state.community.needs.filter((n) => n.status === 'open').length
  return (
    <div className="space-y-8">
      <Notice icon="lock">You can read each requesting team’s situation. Keep it private: never mention it to other teams, including the team giving the parts.</Notice>
      <p className="text-sm text-muted"><span className="font-medium text-ink tabular-nums">{listed}</span> {listed === 1 ? 'listing' : 'listings'} with parts available · <span className="font-medium text-ink tabular-nums">{needs}</span> open {needs === 1 ? 'need' : 'needs'} · <span className="font-medium text-ink tabular-nums">{done}</span> {done === 1 ? 'handover' : 'handovers'} completed</p>
      <div>
        <h3 className="mb-3 text-[15px] font-medium">Waiting for a decision ({waiting.length})</h3>
        {waiting.length ? <ul className="space-y-4">{waiting.map((r) => <RequestCard key={r.id} r={r} onDecide={setDecision} />)}</ul>
          : <EmptyState icon="check" title="No requests waiting" body="Requests for parts appear here, oldest first, with the requesting team’s situation." />}
      </div>
      {approved.length > 0 && <div><h3 className="mb-3 text-[15px] font-medium">Approved, waiting for handover ({approved.length})</h3><ul className="space-y-4">{approved.map((r) => <RequestCard key={r.id} r={r} onDecide={setDecision} />)}</ul></div>}
      <DecisionModal decision={decision} onClose={() => setDecision(null)} />
    </div>
  )
}
