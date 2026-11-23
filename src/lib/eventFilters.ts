import type { CommunityEvent, Difficulty, SkillId, Team } from '../types'
import { fitsAvailability } from './availability'
import { eventEnd, placesLeft } from './events'
import type { Registration } from '../types'

export interface EventFilters {
  readonly topics: readonly SkillId[]
  readonly language: string
  readonly difficulty: readonly Difficulty[]
  /** Calendar dates (YYYY-MM-DD) compared in the viewer's time zone. */
  readonly from: string
  readonly to: string
  readonly formats: readonly ('online' | 'in-person')[]
  /** Only events that fit inside the team's listed availability. */
  readonly fitsMySchedule: boolean
  /** Only events with places left (or external listings, which are registered off-platform). */
  readonly placesAvailable: boolean
  readonly kind: 'all' | 'hosted' | 'external'
  readonly query: string
}

export const EMPTY_EVENT_FILTERS: EventFilters = { topics: [], language: '', difficulty: [], from: '', to: '', formats: [], fitsMySchedule: false, placesAvailable: false, kind: 'all', query: '' }

export const activeEventFilterCount = (f: EventFilters): number =>
  [f.topics, f.difficulty, f.formats].filter((a) => a.length > 0).length + [f.language, f.from, f.to, f.query].filter(Boolean).length + (f.fitsMySchedule ? 1 : 0) + (f.placesAvailable ? 1 : 0) + (f.kind !== 'all' ? 1 : 0)

const localDate = (iso: string, tz: string): string => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))

export function applyEventFilters(events: readonly CommunityEvent[], f: EventFilters, ctx: { readonly team: Team; readonly registrations: readonly Registration[] }): CommunityEvent[] {
  const q = f.query.trim().toLowerCase()
  return events.filter((e) => {
    if (f.kind !== 'all' && e.kind !== f.kind) return false
    if (f.topics.length > 0 && !(e.skill && f.topics.includes(e.skill))) return false
    if (f.language && !e.language.toLowerCase().includes(f.language.toLowerCase())) return false
    if (f.difficulty.length > 0 && !f.difficulty.includes(e.difficulty)) return false
    if (f.formats.length > 0 && !f.formats.includes(e.format)) return false
    const day = localDate(e.startsAt, ctx.team.timeZone)
    if (f.from && day < f.from) return false
    if (f.to && day > f.to) return false
    if (q && !`${e.topic} ${e.description}`.toLowerCase().includes(q)) return false
    if (f.fitsMySchedule && !fitsAvailability(ctx.team, e.startsAt, Math.round((eventEnd(e) - new Date(e.startsAt).getTime()) / 60_000))) return false
    if (f.placesAvailable && e.kind === 'hosted' && placesLeft(e, ctx.registrations) === 0) return false
    return true
  })
}
