import type { AppState, Team } from '../../types'
import type {
  AckLetter,
  Funding,
  LetterKind,
  LetterStatus,
  NeedStatement,
  PartsCategory,
  PartsCondition,
  PartsHandover,
  PartsOffer,
  PartsRegion,
  PartsRequest,
  PartsRequestStatus,
} from './types'

export const PARTS_ROOT = '/collaborate/parts'
export const LETTERS_ROOT = '/collaborate/letters'
export const offerHref = (id: string): string => `${PARTS_ROOT}/offers/${id}`
export const needHref = (id: string): string => `${PARTS_ROOT}/needs/${id}`
export const letterHref = (id: string): string => `${LETTERS_ROOT}/${id}`
export const verifyHref = (code: string): string => `/verify/${encodeURIComponent(code)}`

export const CATEGORY_LABELS: Readonly<Record<PartsCategory, string>> = {
  control: 'Control system',
  motors: 'Motors and servos',
  structure: 'Structure and hardware',
  drivetrain: 'Wheels and drivetrain',
  electronics: 'Batteries and wiring',
  sensors: 'Sensors and cameras',
  tools: 'Tools',
  other: 'Other',
}

/** Shown under each category so teams list parts in the same place. */
export const CATEGORY_HINTS: Readonly<Record<PartsCategory, string>> = {
  control: 'Control Hub, Expansion Hub, Driver Hub, gamepads',
  motors: 'DC motors, servos, gearboxes, servo programmers',
  structure: 'Channel, extrusion, brackets, plates, screws',
  drivetrain: 'Mecanum, omni and traction wheels, bearings, belts',
  electronics: 'Batteries, chargers, switches, cables, fuses',
  sensors: 'Webcams, distance, colour and IMU sensors, encoders',
  tools: 'Hex keys, crimpers, multimeters, cutters',
  other: 'Field elements, game pieces, anything else',
}

export const CONDITION_LABELS: Readonly<Record<PartsCondition, string>> = {
  new: 'New',
  'like-new': 'Like new',
  used: 'Used, working',
  'needs-repair': 'Needs repair',
}

export const HANDOVER_LABELS: Readonly<Record<PartsHandover, string>> = {
  pickup: 'Collect from our team',
  event: 'Hand over at an FTC event',
  either: 'Collection or at an event',
}

export const FUNDING_LABELS: Readonly<Record<Funding, string>> = {
  none: 'No funding for parts this season',
  'very-limited': 'Very limited funding',
  limited: 'Some funding, not enough for essential parts',
  partial: 'Funded, but a specific part is out of reach',
}

export const REQUEST_STATUS: Readonly<Record<PartsRequestStatus, readonly [string, 'neutral' | 'ok' | 'warn' | 'outline']>> = {
  requested: ['Waiting for a coordinator', 'warn'],
  approved: ['Approved · arrange handover', 'ok'],
  declined: ['Not approved', 'neutral'],
  withdrawn: ['Withdrawn', 'neutral'],
  cancelled: ['Handover cancelled', 'neutral'],
  received: ['Received', 'ok'],
}

export const LETTER_KIND_LABELS: Readonly<Record<LetterKind, string>> = {
  mentorship: 'Mentorship',
  technical: 'Technical assistance',
  workshop: 'Workshop',
  outreach: 'Outreach collaboration',
  parts: 'Parts Bank donation',
}

export const LETTER_STATUS: Readonly<Record<LetterStatus, readonly [string, 'neutral' | 'ok' | 'warn' | 'outline']>> = {
  requested: ['Waiting for signature', 'warn'],
  signed: ['Signed', 'ok'],
  declined: ['Declined', 'neutral'],
  withdrawn: ['Withdrawn', 'neutral'],
  revoked: ['Signature withdrawn', 'neutral'],
}

/** The region the team's Parts Bank belongs to, or undefined when it is not open in its country. */
export function partsRegionFor(state: AppState, team: Team | undefined): PartsRegion | undefined {
  return team ? state.community.regions.find((r) => r.country === team.country) : undefined
}

/** Why a team cannot use the Parts Bank yet, or undefined when it can. */
export function partsHold(state: AppState, team: Team | undefined): string | undefined {
  if (state.organizerActive) return 'Switch back to your team to contribute or request parts.'
  if (!team) return 'Register a team to use the Parts Bank.'
  if (!partsRegionFor(state, team)) return 'The Parts Bank is open to teams in the United Arab Emirates for now.'
  if (team.verification && team.verification !== 'verified') return 'Your team can use the Parts Bank once a moderator has verified it.'
  return undefined
}

export const statementFor = (state: AppState, teamId: string): NeedStatement | undefined =>
  state.community.statements.find((s) => s.teamId === teamId)

export const offerFor = (state: AppState, id: string): PartsOffer | undefined => state.community.offers.find((o) => o.id === id)

/** Requests the team made, newest first. */
export const requestsBy = (state: AppState, teamId: string): readonly PartsRequest[] => state.community.requests.filter((r) => r.teamId === teamId)

/** Approved and completed handovers of this team's parts (the only requests a donor can see). */
export const handoversFrom = (state: AppState, teamId: string): readonly PartsRequest[] =>
  state.community.requests.filter((r) => (r.status === 'approved' || r.status === 'received') && offerFor(state, r.offerId)?.teamId === teamId)

/** Parts already received this season, so coordinators can spread parts across teams. */
export const partsReceivedBy = (state: AppState, teamId: string): number =>
  state.community.requests.filter((r) => r.teamId === teamId && r.status === 'received').reduce((sum, r) => sum + r.quantity, 0)

/** Listed parts with something left to request. */
export const isAvailable = (o: PartsOffer): boolean => o.status === 'listed' && o.available > 0

/** A team's own request on an offer that is still open. */
export const openRequestFor = (state: AppState, offerId: string, teamId: string): PartsRequest | undefined =>
  state.community.requests.find((r) => r.offerId === offerId && r.teamId === teamId && (r.status === 'requested' || r.status === 'approved'))

export const lettersFor = (state: AppState, teamId: string) => ({
  asked: state.community.letters.filter((l) => l.requesterTeamId === teamId),
  toSign: state.community.letters.filter((l) => l.recipientTeamId === teamId),
})

/** The person can sign for the receiving team: an owner or coach of it. */
export function canSign(state: AppState, letter: AckLetter): boolean {
  const role = state.viewer?.roles[letter.recipientTeamId]
  return letter.status === 'requested' && (role === 'owner' || role === 'coach')
}

export const PLACEHOLDER = /\[\[[^\]]*\]\]/g
export const placeholders = (text: string): string[] => text.match(PLACEHOLDER) ?? []

/** Names on the letter: fixed at signing, otherwise the teams' current names. */
export function letterParties(state: AppState, letter: AckLetter) {
  if (letter.parties) return letter.parties
  const helper = state.teams.find((t) => t.id === letter.requesterTeamId)
  const helped = state.teams.find((t) => t.id === letter.recipientTeamId)
  return {
    requesterName: helper?.name ?? 'Team',
    requesterNumber: helper?.number,
    recipientName: helped?.name ?? 'Team',
    recipientNumber: helped?.number,
    recipientPlace: helped ? `${helped.city}, ${helped.country}` : '',
  }
}

export const teamLabel = (name: string, number?: string): string => (number ? `${name} (FTC #${number})` : name)

/** Why the team cannot ask for or sign letters yet, or undefined when it can. */
export function letterHold(organizer: boolean, verification?: string): string | undefined {
  if (organizer) return 'Switch back to your team to ask for or sign letters.'
  if (verification && verification !== 'verified') return 'Your team can ask for letters once a moderator has verified it.'
  return undefined
}

export const VERIFY_CODE = /^TB(-[0-9A-F]{4}){4}$/

/** Formats a typed or pasted verification code: upper case, dashes in place. */
export function normaliseCode(input: string): string {
  const raw = input.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/^TB/, '')
  return raw.length === 16 ? `TB-${raw.match(/.{4}/g)!.join('-')}` : input.trim().toUpperCase()
}
