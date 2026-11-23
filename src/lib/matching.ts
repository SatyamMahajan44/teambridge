import { skillLabel } from '../data/options'
import { SUBREGIONS, countryName, subregionOf } from '../data/places'
import type { ProgrammingEnv, SupportType, Team } from '../types'
import { noOverlapMessage, rangeFromNow, summarizeOverlap } from './availability'
import type { OverlapSummary } from './availability'
import { formatHours, hoursApart } from './time'

export type ReasonKind = 'help' | 'language' | 'code' | 'availability' | 'timezone' | 'capacity' | 'exchange' | 'place' | 'mode'

export interface MatchReason {
  readonly kind: ReasonKind
  readonly text: string
}

export interface MatchResult {
  readonly team: Team
  readonly reasons: readonly MatchReason[]
  readonly cautions: readonly string[]
  readonly overlap: OverlapSummary
  readonly sharedLanguages: readonly string[]
  /** Internal sort key only. Never displayed. */
  readonly score: number
}

/** Transparent weights. Awards and competition results are deliberately not inputs. */
const WEIGHTS: Readonly<Record<ReasonKind, number>> = {
  help: 4,
  exchange: 3,
  language: 3,
  availability: 3,
  capacity: 2,
  code: 2,
  timezone: 0,
  place: 1,
  mode: 0,
}
const NO_OVERLAP_PENALTY = 3
const NO_LANGUAGE_PENALTY = 4
const MAX_HELP_REASONS = 3
const STALE_AVAILABILITY_DAYS = 90
const INACTIVE_DAYS = 30
const DAY_MS = 86_400_000

const codeFamily = (env: ProgrammingEnv): string => {
  if (env === 'onbot-java' || env === 'android-studio') return 'Java'
  if (env === 'blocks') return 'Blocks'
  return 'other'
}

/** Whether a team can take on a new ongoing mentorship (season-long). */
export const canMentorOngoing = (t: Pick<Team, 'capacity' | 'acceptingRequests' | 'mentoringPaused'>): boolean =>
  t.acceptingRequests && !t.mentoringPaused && t.capacity > 0

/** Whether a team can still answer a single question. Independent of ongoing capacity. */
export const canHelpOnce = (t: Pick<Team, 'oneTimeHelp' | 'acceptingRequests'>): boolean => t.acceptingRequests && t.oneTimeHelp

export function supportAvailability(team: Team, type: SupportType): { readonly ok: boolean; readonly reason?: string } {
  if (!team.acceptingRequests) return { ok: false, reason: `${team.name} is not accepting requests right now.` }
  if (type === 'one-time') return canHelpOnce(team) ? { ok: true } : { ok: false, reason: `${team.name} is not taking one-time questions right now.` }
  if (canMentorOngoing(team)) return { ok: true }
  const alt = canHelpOnce(team) ? ' They can still answer a one-time question.' : ''
  const why = team.mentoringPaused ? 'has paused ongoing mentoring' : 'has no ongoing mentoring capacity'
  return { ok: false, reason: `${team.name} ${why}.${alt}` }
}

export function isNearby(seeker: Pick<Team, 'country'>, candidate: Pick<Team, 'country'>): boolean {
  if (seeker.country === candidate.country) return true
  const a = subregionOf(seeker.country)
  return a !== undefined && a === subregionOf(candidate.country)
}

export function isSkillExchange(seeker: Team, candidate: Team): boolean {
  const theyHelpMe = candidate.offers.some((s) => seeker.needs.includes(s))
  const iHelpThem = seeker.offers.some((s) => candidate.needs.includes(s))
  return theyHelpMe && iHelpThem
}

export const sharedLanguages = (a: Pick<Team, 'languages'>, b: Pick<Team, 'languages'>): string[] =>
  b.languages.filter((l) => a.languages.some((x) => x.toLowerCase() === l.toLowerCase()))

function helpReasons(seeker: Team, candidate: Team): MatchReason[] {
  return candidate.offers
    .filter((s) => seeker.needs.includes(s))
    .slice(0, MAX_HELP_REASONS)
    .map((s) => ({ kind: 'help' as const, text: `Offers ${skillLabel(s)} support` }))
}

function exchangeReason(seeker: Team, candidate: Team): MatchReason[] {
  if (!isSkillExchange(seeker, candidate)) return []
  const give = seeker.offers.find((s) => candidate.needs.includes(s))
  return give ? [{ kind: 'exchange', text: `Skill exchange: they want help with ${skillLabel(give)}` }] : []
}

function languageReason(shared: readonly string[]): MatchReason[] {
  if (shared.length === 0) return []
  return [{ kind: 'language', text: `${shared.length === 1 ? 'Shared language' : 'Shared languages'}: ${shared.join(', ')}` }]
}

/** Relevant hardware and software: same code environment, same hardware ecosystem, same libraries. */
function codeReasons(seeker: Team, candidate: Team): MatchReason[] {
  const out: MatchReason[] = []
  const family = codeFamily(seeker.programming)
  if (family !== 'other' && family === codeFamily(candidate.programming)) out.push({ kind: 'code', text: `Both teams use ${family}` })
  const hardware = candidate.hardware.filter((h) => seeker.hardware.includes(h))
  if (hardware.length > 0) out.push({ kind: 'code', text: `Same hardware: ${hardware.join(', ')}` })
  const tools = candidate.tools.filter((t) => seeker.tools.includes(t))
  if (tools.length > 0) out.push({ kind: 'code', text: `Both use ${tools.slice(0, 2).join(' and ')}` })
  return out.slice(0, 2)
}

function availabilityReasons(overlap: OverlapSummary): MatchReason[] {
  return overlap.lines.slice(0, 1).map((text) => ({ kind: 'availability' as const, text }))
}

function timezoneReason(seeker: Team, candidate: Team, at: Date): MatchReason[] {
  const diff = hoursApart(seeker.timeZone, candidate.timeZone, at)
  if (diff > 3) return []
  return [{ kind: 'timezone', text: diff === 0 ? 'Same time zone' : `Time zones ${formatHours(diff)} apart` }]
}

/** Ongoing mentorship capacity and one-time help are separate: a full team may still answer a question. */
function capacityReasons(candidate: Team): MatchReason[] {
  if (!candidate.acceptingRequests) return []
  const out: MatchReason[] = []
  if (canMentorOngoing(candidate)) {
    out.push({ kind: 'capacity', text: candidate.capacity === 1 ? 'Open to one more ongoing mentoring partnership' : `Open to ${candidate.capacity} more ongoing mentoring partnerships` })
  } else if (candidate.oneTimeHelp) {
    out.push({ kind: 'capacity', text: 'Ongoing mentoring is full, but open to one-time questions' })
  }
  return out
}

function placeReason(seeker: Team, candidate: Team): MatchReason[] {
  if (seeker.country === candidate.country) return [{ kind: 'place', text: `Also in ${countryName(candidate.country)}` }]
  const region = subregionOf(seeker.country)
  if (region && region === subregionOf(candidate.country)) return [{ kind: 'place', text: `Same region: ${SUBREGIONS[region]}` }]
  return []
}

/** Local versus remote suitability. */
function modeReason(seeker: Team, candidate: Team): MatchReason[] {
  const canMeetInPerson = seeker.mode !== 'remote' && candidate.mode !== 'remote'
  if (canMeetInPerson && seeker.country === candidate.country) return [{ kind: 'mode', text: 'Both open to meeting in person, and in the same country' }]
  if (seeker.mode !== 'in-person' && candidate.mode !== 'in-person') return [{ kind: 'mode', text: 'Both open to remote sessions' }]
  return []
}

const daysSince = (iso: string | undefined, at: Date): number | undefined => (iso ? Math.floor((at.getTime() - new Date(iso).getTime()) / DAY_MS) : undefined)

function cautionsFor(seeker: Team, candidate: Team, overlap: OverlapSummary, shared: readonly string[], at: Date): string[] {
  const cautions: string[] = []
  if (!candidate.acceptingRequests) cautions.push('Not accepting requests right now')
  else if (candidate.mentoringPaused) cautions.push('Ongoing mentoring is paused')
  else if (candidate.capacity <= 0 && !candidate.oneTimeHelp) cautions.push('No mentoring capacity and not taking one-time questions')
  if (shared.length === 0) cautions.push('No shared language listed')
  if (!overlap.hasOverlap) cautions.push(noOverlapMessage(overlap, candidate.name))
  else if (overlap.dstShift) cautions.push('Times shift when daylight saving changes. Re-check before each session.')
  const diff = hoursApart(seeker.timeZone, candidate.timeZone, at)
  if (diff >= 8) cautions.push(`${formatHours(diff)} time difference`)
  if (seeker.mode === 'in-person' && candidate.mode === 'remote') cautions.push('Prefers remote sessions')
  const stale = daysSince(candidate.availabilityConfirmedAt, at)
  if (stale !== undefined && stale > STALE_AVAILABILITY_DAYS) cautions.push(`Availability last confirmed ${stale} days ago`)
  const idle = daysSince(candidate.lastActiveAt, at)
  if (idle !== undefined && idle > INACTIVE_DAYS) cautions.push(`Last active ${idle} days ago`)
  return cautions
}

export function matchTeam(seeker: Team, candidate: Team, at: Date = new Date()): MatchResult {
  const overlap = summarizeOverlap({ ...seeker, city: seeker.city }, { ...candidate, city: candidate.city }, rangeFromNow(at, 28))
  const shared = sharedLanguages(seeker, candidate)
  const reasons: MatchReason[] = [
    ...helpReasons(seeker, candidate),
    ...exchangeReason(seeker, candidate),
    ...languageReason(shared),
    ...availabilityReasons(overlap),
    ...codeReasons(seeker, candidate),
    ...capacityReasons(candidate),
    ...timezoneReason(seeker, candidate, at),
    ...placeReason(seeker, candidate),
    ...modeReason(seeker, candidate),
  ]
  let score = reasons.reduce((sum, r) => sum + WEIGHTS[r.kind], 0)
  if (!overlap.hasOverlap) score -= NO_OVERLAP_PENALTY
  if (shared.length === 0) score -= NO_LANGUAGE_PENALTY
  return { team: candidate, reasons, cautions: cautionsFor(seeker, candidate, overlap, shared, at), overlap, sharedLanguages: shared, score }
}

export function rankTeams(seeker: Team, candidates: readonly Team[], at: Date = new Date()): MatchResult[] {
  return candidates
    .filter((c) => c.id !== seeker.id)
    .map((c) => matchTeam(seeker, c, at))
    .sort((a, b) => b.score - a.score || a.team.name.localeCompare(b.team.name))
}

/** Reasons worth showing on a compact card: the most specific ones first, mode reasons last. */
export function topReasons(result: MatchResult, limit = 4): readonly MatchReason[] {
  return result.reasons.filter((r) => r.kind !== 'mode' && r.kind !== 'timezone').slice(0, limit)
}

export interface Recommendations {
  readonly nearby: readonly MatchResult[]
  readonly international: readonly MatchResult[]
}

/** Recommendations favour teams that can actually help with something the seeker needs. */
export function recommend(seeker: Team, candidates: readonly Team[], perGroup = 3, at: Date = new Date()): Recommendations {
  const ranked = rankTeams(seeker, candidates, at).filter((r) => r.reasons.some((x) => x.kind === 'help' || x.kind === 'exchange'))
  return {
    nearby: ranked.filter((r) => isNearby(seeker, r.team)).slice(0, perGroup),
    international: ranked.filter((r) => !isNearby(seeker, r.team)).slice(0, perGroup),
  }
}
