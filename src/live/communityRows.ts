import type {
  AckLetter,
  CommunityState,
  Funding,
  LetterKind,
  LetterSourceKind,
  LetterStatus,
  NeedStatement,
  PartsCategory,
  PartsCondition,
  PartsHandover,
  PartsNeed,
  PartsOffer,
  PartsRegion,
  PartsRequest,
  PartsRequestStatus,
} from '../state/community/types'
import type { Row } from './rows'

/** Supabase returns timestamps as strings, PGlite as Date objects. */
const iso = (v: unknown): string => (v instanceof Date ? v.toISOString() : String(v ?? ''))
const day = (v: unknown): string => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '').slice(0, 10))
const opt = (v: unknown): string | undefined => (v === null || v === undefined || v === '' ? undefined : String(v))
const optIso = (v: unknown): string | undefined => (v === null || v === undefined ? undefined : iso(v))

export const regionFromRow = (r: Row): PartsRegion => ({ country: String(r.country), name: String(r.name) })

export const offerFromRow = (r: Row): PartsOffer => ({
  id: String(r.id),
  teamId: String(r.team_id),
  country: String(r.country),
  name: String(r.name),
  category: r.category as PartsCategory,
  condition: r.condition as PartsCondition,
  quantity: Number(r.quantity),
  available: Number(r.available),
  details: String(r.details ?? ''),
  handover: r.handover as PartsHandover,
  area: String(r.area),
  forNeedId: opt(r.for_need_id),
  status: r.status === 'withdrawn' ? 'withdrawn' : 'listed',
  createdAt: iso(r.created_at),
})

export const needFromRow = (r: Row): PartsNeed => ({
  id: String(r.id),
  teamId: String(r.team_id),
  country: String(r.country),
  title: String(r.title),
  category: r.category as PartsCategory,
  quantity: Number(r.quantity),
  purpose: String(r.purpose),
  neededBy: r.needed_by ? day(r.needed_by) : undefined,
  status: r.status === 'met' || r.status === 'closed' ? r.status : 'open',
  createdAt: iso(r.created_at),
})

export const requestFromRow = (r: Row): PartsRequest => ({
  id: String(r.id),
  offerId: String(r.offer_id),
  teamId: String(r.team_id),
  needId: opt(r.need_id),
  quantity: Number(r.quantity),
  // Absent in parts_handovers: the contributing team never sees why parts were asked for.
  purpose: String(r.purpose ?? ''),
  status: r.status as PartsRequestStatus,
  coordinatorNote: opt(r.coordinator_note),
  decidedAt: optIso(r.decided_at),
  receivedAt: optIso(r.received_at),
  createdAt: iso(r.created_at),
})

export const statementFromRow = (r: Row): NeedStatement => ({
  teamId: String(r.team_id),
  funding: r.funding as Funding,
  details: String(r.details),
  updatedAt: iso(r.updated_at),
})

export const letterFromRow = (r: Row): AckLetter => ({
  id: String(r.id),
  requesterTeamId: String(r.requester_team_id ?? ''),
  recipientTeamId: String(r.recipient_team_id ?? ''),
  kind: r.kind as LetterKind,
  source: r.source_kind && r.source_id ? { kind: r.source_kind as LetterSourceKind, id: String(r.source_id) } : undefined,
  title: String(r.title),
  body: String(r.body),
  periodStart: day(r.period_start),
  periodEnd: day(r.period_end),
  requestNote: opt(r.request_note),
  requesterLogo: opt(r.requester_logo),
  recipientLogo: opt(r.recipient_logo),
  status: r.status as LetterStatus,
  editedByRecipient: Boolean(r.edited_by_recipient),
  declineNote: opt(r.decline_note),
  parties: r.recipient_name
    ? { requesterName: String(r.requester_name), requesterNumber: opt(r.requester_number), recipientName: String(r.recipient_name), recipientNumber: opt(r.recipient_number), recipientPlace: String(r.recipient_place ?? '') }
    : undefined,
  signature: r.signed_at && r.signer_name
    ? { name: String(r.signer_name), role: String(r.signer_role), image: opt(r.signature), at: iso(r.signed_at) }
    : undefined,
  verifyCode: opt(r.verify_code),
  contentHash: opt(r.content_hash),
  revokedAt: optIso(r.revoked_at),
  revokeNote: opt(r.revoke_note),
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
})

/** Rows of the community tables, exactly as row-level security returned them. */
export interface CommunitySnapshot {
  readonly regions: readonly Row[]
  readonly offers: readonly Row[]
  readonly needs: readonly Row[]
  readonly requests: readonly Row[]
  /** Approved handovers of the team's own parts, without the requesting team's private text. */
  readonly handovers: readonly Row[]
  readonly statements: readonly Row[]
  readonly letters: readonly Row[]
}

export const EMPTY_COMMUNITY_SNAPSHOT: CommunitySnapshot = { regions: [], offers: [], needs: [], requests: [], handovers: [], statements: [], letters: [] }

const newest = <T extends { readonly createdAt: string }>(list: T[]): T[] => list.sort((a, b) => b.createdAt.localeCompare(a.createdAt))

export function communityState(snap: CommunitySnapshot): CommunityState {
  return {
    regions: snap.regions.map(regionFromRow),
    offers: newest(snap.offers.map(offerFromRow)),
    needs: newest(snap.needs.map(needFromRow)),
    requests: newest([...snap.requests, ...snap.handovers.filter((h) => !snap.requests.some((r) => r.id === h.id))].map(requestFromRow)),
    statements: snap.statements.map(statementFromRow),
    letters: newest(snap.letters.map(letterFromRow)),
  }
}
