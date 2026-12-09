import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { communityApi, useCommunityCall } from '../../live/communityApi'
import { letterDate } from '../../lib/letterDraft'
import { relativeTime } from '../../lib/time'
import { useAppState } from '../../state/AppState'
import { FUNDING_LABELS, handoversFrom, LETTERS_ROOT, needHref, offerFor, offerHref, PARTS_ROOT, requestsBy, statementFor } from '../../state/community/selectors'
import type { PartsRequest } from '../../state/community/types'
import { findTeam } from '../../state/selectors'
import { Button, ButtonLink } from '../ui/Button'
import { Tag } from '../ui/Chips'
import { Icon } from '../ui/Icon'
import { Checkbox } from '../ui/Field'
import { Card, EmptyState, Notice } from '../ui/Layout'
import { Modal } from '../ui/Modal'
import { MessageTeamLink, RequestTag } from './PartsBits'

function Section({ title, children, action }: { readonly title: string; readonly children: ReactNode; readonly action?: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-medium">{title}</h2>{action}</div>
      {children}
    </section>
  )
}

/** Receipt cannot be undone, so it is confirmed; a need these parts answer can be closed at the same time. */
function ReceivedDialog({ r, onClose }: { readonly r: PartsRequest; readonly onClose: () => void }) {
  const { state } = useAppState()
  const { run, busy } = useCommunityCall()
  const offer = offerFor(state, r.offerId)
  const donor = offer ? findTeam(state, offer.teamId) : undefined
  const needId = r.needId ?? offer?.forNeedId
  const need = state.community.needs.find((n) => n.id === needId && n.status === 'open')
  const [closeNeed, setCloseNeed] = useState(Boolean(need))
  const confirm = async () => {
    const result = await run(() => communityApi.confirmReceived(r.id, Boolean(need) && closeNeed), 'Marked as received', `${donor?.name ?? 'The team'} has been told and can now ask you for an acknowledgement letter.`)
    if (result.ok) onClose()
  }
  return (
    <Modal open onClose={onClose} title="Confirm you received the parts" description={`${r.quantity} × ${offer?.name ?? 'parts'} from ${donor?.name ?? 'a team'}`}
      footer={<><Button variant="secondary" onClick={onClose}>Not yet</Button><Button disabled={busy} onClick={() => void confirm()}>We received them</Button></>}>
      <div className="space-y-4">
        <p className="text-sm text-ink-soft">Confirm only once the parts are with your team. This cannot be undone, and {donor?.name ?? 'the contributing team'} is told in your conversation.</p>
        {need && <Checkbox checked={closeNeed} onChange={setCloseNeed} label={`Also mark your need “${need.title}” as met`} description="Other teams then stop offering parts for it." />}
      </div>
    </Modal>
  )
}

function OwnRequest({ r }: { readonly r: PartsRequest }) {
  const { state } = useAppState()
  const { run, busy } = useCommunityCall()
  const [confirming, setConfirming] = useState(false)
  const offer = offerFor(state, r.offerId)
  const donor = offer ? findTeam(state, offer.teamId) : undefined
  return (
    <li id={r.id} className="scroll-mt-28">
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium text-ink">{offer ? <Link to={offerHref(offer.id)} className="hover:text-accent-strong">{r.quantity} × {offer.name}</Link> : `${r.quantity} parts`}</p>
            <p className="mt-0.5 text-[13px] text-muted">From {donor?.name ?? 'a team'} · requested {relativeTime(r.createdAt)}</p>
          </div>
          <RequestTag status={r.status} />
        </div>
        <p className="mt-2 text-sm text-ink-soft">{r.purpose}</p>
        {r.coordinatorNote && <p className="mt-2 text-[13px] text-muted">Coordinator’s note: {r.coordinatorNote}</p>}
        {r.status === 'received' && r.receivedAt && <p className="mt-2 text-[13px] text-muted">Received {letterDate(r.receivedAt)}.</p>}
        {(r.status === 'requested' || r.status === 'approved') && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
            {r.status === 'approved' && <Button size="sm" disabled={busy} onClick={() => setConfirming(true)}><Icon name="check" /> We received the parts</Button>}
            {r.status === 'approved' && donor && <MessageTeamLink teamId={donor.id} label="Arrange handover" />}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => communityApi.withdrawRequest(r.id), 'Request withdrawn', r.status === 'approved' ? 'The parts are available to other teams again.' : undefined)}>Withdraw request</Button>
          </div>
        )}
        {confirming && <ReceivedDialog r={r} onClose={() => setConfirming(false)} />}
      </Card>
    </li>
  )
}

function Handover({ r }: { readonly r: PartsRequest }) {
  const { state } = useAppState()
  const offer = offerFor(state, r.offerId)
  const team = findTeam(state, r.teamId)
  // A letter already asked for (or signed) about this handover is linked instead of a second request.
  const letter = state.community.letters.find((l) => l.source?.kind === 'parts' && l.source.id === r.id && (l.status === 'requested' || l.status === 'signed'))
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-card px-4 py-3 text-sm">
      <span className="min-w-0 flex-1"><span className="font-medium">{r.quantity} × {offer?.name}</span><span className="text-muted"> to {team?.name ?? 'a team'}</span></span>
      <RequestTag status={r.status} />
      {r.status === 'approved' && <MessageTeamLink teamId={r.teamId} label="Arrange handover" />}
      {r.status === 'received' && (letter
        ? <ButtonLink size="sm" variant="secondary" to={`${LETTERS_ROOT}/${letter.id}`}>{letter.status === 'signed' ? 'View letter' : 'Letter requested'}</ButtonLink>
        : <ButtonLink size="sm" variant="secondary" to={`${LETTERS_ROOT}/new?source=${encodeURIComponent(`parts:${r.id}`)}`}>Ask for a letter</ButtonLink>)}
    </li>
  )
}

/** Everything the signed-in team has in the Parts Bank: requests, contributions, needs and its private statement. */
export function YourParts() {
  const { state, me } = useAppState()
  const { run, busy } = useCommunityCall()
  const requests = requestsBy(state, me.id)
  const offers = state.community.offers.filter((o) => o.teamId === me.id)
  const handovers = handoversFrom(state, me.id)
  const needs = state.community.needs.filter((n) => n.teamId === me.id)
  const statement = statementFor(state, me.id)
  return (
    <div className="space-y-10">
      <Section title="Your requests" action={<ButtonLink size="sm" variant="secondary" to={PARTS_ROOT}>Browse parts</ButtonLink>}>
        {requests.length ? <ul className="space-y-3">{requests.map((r) => <OwnRequest key={r.id} r={r} />)}</ul> : <EmptyState icon="inbox" title="No requests yet" body="Browse available parts and request what your team needs. A coordinator reviews every request." />}
      </Section>

      <Section title="Parts you contributed" action={<ButtonLink size="sm" variant="secondary" to={`${PARTS_ROOT}/contribute`}>Contribute parts</ButtonLink>}>
        {offers.length ? (
          <ul className="space-y-2">{offers.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-card px-4 py-3 text-sm">
              <Link to={offerHref(o.id)} className="min-w-0 flex-1 font-medium hover:text-accent-strong">{o.name}</Link>
              {o.status === 'withdrawn' ? <Tag>Withdrawn</Tag> : <span className="text-muted tabular-nums">{o.available} of {o.quantity} available</span>}
            </li>
          ))}</ul>
        ) : <EmptyState icon="plus" title="Nothing listed yet" body="List parts your team no longer needs. A coordinator will match them with the teams that need them most." />}
        {handovers.length > 0 && <div className="space-y-2 pt-2"><h3 className="text-[15px] font-medium">Approved handovers</h3><ul className="space-y-2">{handovers.map((r) => <Handover key={r.id} r={r} />)}</ul></div>}
      </Section>

      <Section title="Your posted needs" action={<ButtonLink size="sm" variant="secondary" to={`${PARTS_ROOT}/needs/new`}>Post a need</ButtonLink>}>
        {needs.length ? (
          <ul className="space-y-2">{needs.map((n) => (
            <li key={n.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-card px-4 py-3 text-sm">
              <Link to={needHref(n.id)} className="min-w-0 flex-1 font-medium hover:text-accent-strong">{n.quantity} × {n.title}</Link>
              {n.status === 'open' ? <>
                <ButtonLink size="sm" variant="secondary" to={`${needHref(n.id)}/edit`}>Edit</ButtonLink>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(() => communityApi.closeNeed(n.id, true), 'Need marked as met')}>Mark as met</Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => communityApi.closeNeed(n.id, false), 'Need closed')}>Close, no longer needed</Button>
              </> : <Tag tone={n.status === 'met' ? 'ok' : 'neutral'}>{n.status === 'met' ? 'Met' : 'Closed'}</Tag>}
            </li>
          ))}</ul>
        ) : <EmptyState icon="search" title="No needs posted" body="Can’t find a part? Post what you need and what it is for. Teams with spare parts can offer them to you." />}
      </Section>

      <Section title="Your situation" action={<ButtonLink size="sm" variant="secondary" to={`${PARTS_ROOT}/situation`}>{statement ? 'Update' : 'Add'}</ButtonLink>}>
        <Notice icon="lock">Only your team and the Parts Bank coordinators can read this. Teams that contribute parts never see it.</Notice>
        {statement
          ? <Card className="p-4 text-sm sm:p-5"><p className="font-medium">{FUNDING_LABELS[statement.funding]}</p><p className="mt-1 whitespace-pre-wrap text-ink-soft">{statement.details}</p><p className="mt-2 text-[13px] text-muted">Updated {relativeTime(statement.updatedAt)}</p></Card>
          : <p className="text-sm text-muted">Coordinators read this before approving requests. Add it before you request parts or post a need.</p>}
      </Section>
    </div>
  )
}
