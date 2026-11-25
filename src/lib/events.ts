import type { CommunityEvent, Registration } from '../types'

export const eventEnd = (e: Pick<CommunityEvent, 'startsAt' | 'durationMinutes'>): number => new Date(e.startsAt).getTime() + e.durationMinutes * 60_000

export const isUpcomingEvent = (e: Pick<CommunityEvent, 'startsAt' | 'durationMinutes'>, now: Date = new Date()): boolean => eventEnd(e) > now.getTime()

/** How many places one registration takes, given the event's capacity unit. */
export const placesNeeded = (e: Pick<CommunityEvent, 'capacityUnit'>, r: Pick<Registration, 'participants'>): number =>
  e.capacityUnit === 'people' ? Math.max(1, r.participants ?? 1) : 1

/** Places used: other teams' attendance (counted by the server) plus the registrations the viewer can see. */
export function placesTaken(e: CommunityEvent, registrations: readonly Registration[]): number {
  return (
    e.baseAttendees +
    registrations.filter((r) => r.eventId === e.id && r.status === 'going').reduce((sum, r) => sum + placesNeeded(e, r), 0)
  )
}

export const placesLeft = (e: CommunityEvent, registrations: readonly Registration[]): number => Math.max(e.capacity - placesTaken(e, registrations), 0)

export const hasRoomFor = (e: CommunityEvent, registrations: readonly Registration[], needed: number): boolean => placesTaken(e, registrations) + needed <= e.capacity

export const waitlistOf = (e: Pick<CommunityEvent, 'id'>, registrations: readonly Registration[]): Registration[] =>
  registrations.filter((r) => r.eventId === e.id && r.status === 'waitlist').sort((a, b) => a.createdAt.localeCompare(b.createdAt))

/** Moves waitlisted registrations to "going", in order, while there is room. Returns the updated list and who was promoted. */
export function promoteWaitlist(e: CommunityEvent, registrations: readonly Registration[]): { readonly registrations: Registration[]; readonly promoted: Registration[] } {
  let current = [...registrations]
  const promoted: Registration[] = []
  for (const waiting of waitlistOf(e, registrations)) {
    if (!hasRoomFor(e, current, placesNeeded(e, waiting))) break
    const next = { ...waiting, status: 'going' as const }
    current = current.map((r) => (r.id === waiting.id ? next : r))
    promoted.push(next)
  }
  return { registrations: current, promoted }
}

// ───────────────────────── Duplicate detection ─────────────────────────

const normalizeUrl = (url: string | undefined): string => {
  if (!url) return ''
  try {
    const u = new URL(url.trim())
    return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}`.toLowerCase()
  } catch {
    return url.trim().toLowerCase()
  }
}

const tokens = (text: string): Set<string> =>
  new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2),
  )

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0
  let shared = 0
  for (const t of a) if (b.has(t)) shared++
  return shared / (a.size + b.size - shared)
}

export interface DuplicateHit {
  readonly event: CommunityEvent
  readonly reason: string
}

/** Flags likely duplicates: same source or registration link, or a very similar title within a day of the same start. */
export function findDuplicateEvents(candidate: Pick<CommunityEvent, 'id' | 'topic' | 'startsAt' | 'external'>, existing: readonly CommunityEvent[]): DuplicateHit[] {
  const hits: DuplicateHit[] = []
  const urls = [candidate.external?.sourceUrl, candidate.external?.registrationUrl].map(normalizeUrl).filter(Boolean)
  const title = tokens(candidate.topic)
  for (const e of existing) {
    if (e.id === candidate.id || e.status === 'declined' || e.status === 'cancelled') continue
    const theirUrls = [e.external?.sourceUrl, e.external?.registrationUrl].map(normalizeUrl).filter(Boolean)
    if (urls.some((u) => theirUrls.includes(u))) {
      hits.push({ event: e, reason: 'Same source or registration link' })
      continue
    }
    const close = Math.abs(new Date(e.startsAt).getTime() - new Date(candidate.startsAt).getTime()) <= 24 * 3_600_000
    if (close && jaccard(title, tokens(e.topic)) >= 0.6) hits.push({ event: e, reason: 'Very similar title at nearly the same time' })
  }
  return hits
}
