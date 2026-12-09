/**
 * Parts Bank and acknowledgement letters. Every record here is written by the database functions in
 * supabase/migrations/20261210000000_community.sql; the app only reads them and calls those functions.
 */

export type PartsCategory = 'control' | 'motors' | 'structure' | 'drivetrain' | 'electronics' | 'sensors' | 'tools' | 'other'
export type PartsCondition = 'new' | 'like-new' | 'used' | 'needs-repair'
export type PartsHandover = 'pickup' | 'event' | 'either'
export type PartsRequestStatus = 'requested' | 'approved' | 'declined' | 'withdrawn' | 'cancelled' | 'received'
export type Funding = 'none' | 'very-limited' | 'limited' | 'partial'

/** A country where the Parts Bank is open. */
export interface PartsRegion {
  readonly country: string
  readonly name: string
}

/** Spare parts a team has contributed. `available` is what coordinators have not yet allocated. */
export interface PartsOffer {
  readonly id: string
  readonly teamId: string
  readonly country: string
  readonly name: string
  readonly category: PartsCategory
  readonly condition: PartsCondition
  readonly quantity: number
  readonly available: number
  readonly details: string
  readonly handover: PartsHandover
  readonly area: string
  /** Offered in answer to one team's need; only that team can request it. */
  readonly forNeedId?: string
  readonly status: 'listed' | 'withdrawn'
  readonly createdAt: string
}

/** Parts a team is looking for. Other teams see what is needed, never why. */
export interface PartsNeed {
  readonly id: string
  readonly teamId: string
  readonly country: string
  readonly title: string
  readonly category: PartsCategory
  readonly quantity: number
  readonly purpose: string
  readonly neededBy?: string
  readonly status: 'open' | 'met' | 'closed'
  readonly createdAt: string
}

/** A team asking for listed parts. Coordinators approve, decline or cancel it. */
export interface PartsRequest {
  readonly id: string
  readonly offerId: string
  readonly teamId: string
  readonly needId?: string
  readonly quantity: number
  readonly purpose: string
  readonly status: PartsRequestStatus
  readonly coordinatorNote?: string
  readonly decidedAt?: string
  readonly receivedAt?: string
  readonly createdAt: string
}

/** Private to the team and coordinators. */
export interface NeedStatement {
  readonly teamId: string
  readonly funding: Funding
  readonly details: string
  readonly updatedAt: string
}

export type LetterKind = 'mentorship' | 'technical' | 'workshop' | 'outreach' | 'parts'
export type LetterSourceKind = 'connection' | 'help' | 'event' | 'parts' | 'review'
export type LetterStatus = 'requested' | 'signed' | 'declined' | 'withdrawn' | 'revoked'

export interface LetterSource {
  readonly kind: LetterSourceKind
  readonly id: string
}

/** Names as printed on a signed letter, fixed when it was signed. */
export interface LetterParties {
  readonly requesterName: string
  readonly requesterNumber?: string
  readonly recipientName: string
  readonly recipientNumber?: string
  readonly recipientPlace: string
}

export interface LetterSignature {
  readonly name: string
  readonly role: string
  /** JPEG or PNG data URL; loaded when the letter is opened. */
  readonly image?: string
  readonly at: string
}

export interface AckLetter {
  readonly id: string
  /** The team that helped, and asked for the letter. */
  readonly requesterTeamId: string
  /** The team that was helped, and signs. */
  readonly recipientTeamId: string
  readonly kind: LetterKind
  readonly source?: LetterSource
  readonly title: string
  readonly body: string
  readonly periodStart: string
  readonly periodEnd: string
  readonly requestNote?: string
  readonly requesterLogo?: string
  readonly recipientLogo?: string
  readonly status: LetterStatus
  readonly editedByRecipient: boolean
  readonly declineNote?: string
  readonly parties?: LetterParties
  readonly signature?: LetterSignature
  readonly verifyCode?: string
  readonly contentHash?: string
  readonly revokedAt?: string
  readonly revokeNote?: string
  readonly createdAt: string
  readonly updatedAt: string
}

/** A letter's images, fetched only when it is opened. */
export interface LetterImages {
  readonly requesterLogo?: string
  readonly recipientLogo?: string
  readonly signature?: string
}

export interface CommunityState {
  readonly regions: readonly PartsRegion[]
  readonly offers: readonly PartsOffer[]
  readonly needs: readonly PartsNeed[]
  readonly requests: readonly PartsRequest[]
  readonly statements: readonly NeedStatement[]
  readonly letters: readonly AckLetter[]
}

export const EMPTY_COMMUNITY: CommunityState = { regions: [], offers: [], needs: [], requests: [], statements: [], letters: [] }

/** What public.verify_letter() returns for a signed or revoked letter. */
export interface VerifiedLetter {
  readonly status: 'signed' | 'revoked'
  readonly code: string
  readonly kind: LetterKind
  readonly title: string
  readonly body: string
  readonly periodStart: string
  readonly periodEnd: string
  readonly requesterName: string
  readonly requesterNumber: string | null
  readonly recipientName: string
  readonly recipientNumber: string | null
  readonly recipientPlace: string
  readonly signerName: string
  readonly signerRole: string
  readonly signedAt: string
  readonly contentHash: string
  readonly linkedRecord: boolean
  readonly revokedAt: string | null
}
