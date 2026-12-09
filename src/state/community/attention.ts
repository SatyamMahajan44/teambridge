import type { AppState } from '../../types'
import type { AttentionItem } from '../attention'
import { findTeam } from '../selectors'
import { letterHref, offerFor, offerHref, PARTS_ROOT } from './selectors'

const RECENT_MS = 14 * 86_400_000

/** Parts Bank and letter items for the dashboard's "Needs your attention". Built only from records. */
export function communityAttention(state: AppState, account: string, now: Date): AttentionItem[] {
  if (state.organizerActive) return []
  const name = (id: string) => findTeam(state, id)?.name ?? 'A team'
  const recent = (at?: string) => Boolean(at && now.getTime() - Date.parse(at) < RECENT_MS)
  const items: AttentionItem[] = []

  for (const l of state.community.letters) {
    if (l.recipientTeamId === account && l.status === 'requested') {
      items.push({ id: `letter-sign-${l.id}`, kind: 'letter', title: `${name(l.requesterTeamId)} asked your team for an acknowledgement letter`, detail: `“${l.title}”. Review the wording, then an owner or coach signs it.`, href: letterHref(l.id), action: 'Review letter', needsAction: true })
    }
    if (l.requesterTeamId === account && l.status === 'signed' && recent(l.signature?.at)) {
      items.push({ id: `letter-signed-${l.id}`, kind: 'letter', title: `${name(l.recipientTeamId)} signed your acknowledgement letter`, detail: `“${l.title}” is ready to download.`, href: letterHref(l.id), action: 'Download PDF', needsAction: false })
    }
    if (l.requesterTeamId === account && l.status === 'declined' && recent(l.updatedAt)) {
      items.push({ id: `letter-declined-${l.id}`, kind: 'letter', title: `${name(l.recipientTeamId)} declined your letter request`, detail: l.declineNote ?? '', href: letterHref(l.id), action: 'Open', needsAction: false })
    }
  }

  for (const r of state.community.requests) {
    const offer = offerFor(state, r.offerId)
    if (!offer) continue
    const what = `${r.quantity} × ${offer.name}`
    if (r.teamId === account && r.status === 'approved') {
      items.push({ id: `parts-receive-${r.id}`, kind: 'parts', title: `Approved: ${what} from ${name(offer.teamId)}`, detail: 'Arrange the handover in Messages, then confirm when the parts arrive.', href: `${PARTS_ROOT}?tab=mine#${r.id}`, action: 'Confirm receipt', needsAction: true })
    }
    if (r.teamId === account && r.status === 'declined' && recent(r.decidedAt)) {
      items.push({ id: `parts-declined-${r.id}`, kind: 'parts', title: `Parts request not approved: ${offer.name}`, detail: r.coordinatorNote ?? '', href: `${PARTS_ROOT}?tab=mine#${r.id}`, action: 'Open', needsAction: false })
    }
    if (offer.teamId === account && r.teamId !== account && r.status === 'approved') {
      items.push({ id: `parts-handover-${r.id}`, kind: 'parts', title: `Hand over ${what} to ${name(r.teamId)}`, detail: 'A coordinator approved this. Arrange the handover in Messages.', href: offerHref(offer.id), action: 'Open', needsAction: false })
    }
  }

  for (const o of state.community.offers) {
    const need = o.forNeedId ? state.community.needs.find((n) => n.id === o.forNeedId && n.teamId === account) : undefined
    if (!need || o.status !== 'listed' || o.available === 0 || state.community.requests.some((r) => r.offerId === o.id && r.teamId === account)) continue
    items.push({ id: `parts-offered-${o.id}`, kind: 'parts', title: `${name(o.teamId)} offered parts for “${need.title}”`, detail: `${o.available} × ${o.name}. Request them so a coordinator can approve the handover.`, href: offerHref(o.id), action: 'Request parts', needsAction: true })
  }
  return items
}
