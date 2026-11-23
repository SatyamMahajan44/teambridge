import { skillLabel, labelOf, MODES, PROGRAMMING, EXPERIENCE, SUPPORT_TYPES } from '../data/options'
import { SUBREGIONS, countryName, subregionOf } from '../data/places'
import { DEFAULT_LOOKING_FOR } from '../types'
import type { Experience, LookingFor, MeetingMode, ProgrammingEnv, SkillId, SupportType, Team } from '../types'
import { overlapBetween } from './availability'
import { canHelpOnce, canMentorOngoing, isNearby, isSkillExchange } from './matching'
import type { MatchResult } from './matching'

/**
 * Three layers of preference, kept deliberately separate:
 *  A. Team defaults  — saved on the Team record (skills, needs, languages, availability, setup).
 *  B. Individual     — notifications, digest and display, saved per account (see IndividualPrefs).
 *  C. Temporary      — the TeamFilters below: a search done today. They start from the team
 *                      defaults, can be widened or reset at any time, and never change layer A
 *                      unless the person explicitly chooses "Save as defaults".
 */

export type View = 'all' | 'near' | 'international' | 'mentors' | 'exchange'

export interface WhenWindow {
  readonly label: string
  /** UTC ISO instants. */
  readonly from: string
  readonly to: string
}

export interface TeamFilters {
  readonly query: string
  /** '' | 'c:AE' | 'r:mena' */
  readonly place: string
  readonly languages: readonly string[]
  readonly skills: readonly SkillId[]
  readonly experience: readonly Experience[]
  readonly modes: readonly MeetingMode[]
  readonly programming: readonly ProgrammingEnv[]
  readonly support: SupportType | null
  /** Teams free inside this window are listed first. Nobody is hidden for being busy. */
  readonly when: WhenWindow | null
}

export const EMPTY_FILTERS: TeamFilters = {
  query: '',
  place: '',
  languages: [],
  skills: [],
  experience: [],
  modes: [],
  programming: [],
  support: null,
  when: null,
}

/** Layer C starts from layer A: a team's saved needs, languages and meeting format. */
export function defaultFiltersFor(team: Team): TeamFilters {
  const looking = team.lookingFor ?? DEFAULT_LOOKING_FOR
  const region = subregionOf(team.country)
  const place = looking.scope === 'country' ? `c:${team.country}` : looking.scope === 'region' ? (region ? `r:${region}` : `c:${team.country}`) : ''
  return {
    ...EMPTY_FILTERS,
    place,
    languages: team.languages,
    skills: team.needs,
    modes: team.mode === 'either' ? [] : [team.mode],
    support: looking.support,
  }
}

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x))

export const filtersEqual = (a: TeamFilters, b: TeamFilters): boolean =>
  a.query === b.query &&
  a.place === b.place &&
  sameSet(a.languages, b.languages) &&
  sameSet(a.skills, b.skills) &&
  sameSet(a.experience, b.experience) &&
  sameSet(a.modes, b.modes) &&
  sameSet(a.programming, b.programming) &&
  a.support === b.support &&
  a.when?.label === b.when?.label &&
  a.when?.from === b.when?.from

export const activeFilterCount = (f: TeamFilters): number =>
  [f.query, f.place].filter(Boolean).length +
  [f.languages, f.skills, f.experience, f.modes, f.programming].filter((a) => a.length > 0).length +
  (f.support ? 1 : 0) +
  (f.when ? 1 : 0)

// ───────────────────────── Chips ─────────────────────────

export interface FilterChip {
  readonly id: string
  readonly label: string
  /** 'default' chips come from saved team defaults; 'temporary' chips exist only for this search. */
  readonly origin: 'default' | 'temporary'
}

function placeLabel(place: string): string {
  const [kind, value] = place.split(':')
  return kind === 'c' ? countryName(value) : (SUBREGIONS[value as keyof typeof SUBREGIONS] ?? value)
}

export function filterChips(f: TeamFilters, defaults: TeamFilters): FilterChip[] {
  const origin = (list: readonly string[], base: readonly string[], value: string): 'default' | 'temporary' => (base.includes(value) && sameSet(list, base) ? 'default' : 'temporary')
  const chips: FilterChip[] = []
  if (f.query.trim()) chips.push({ id: 'query', label: `Text: “${f.query.trim()}”`, origin: 'temporary' })
  if (f.place) chips.push({ id: 'place', label: `Place: ${placeLabel(f.place)}`, origin: f.place === defaults.place ? 'default' : 'temporary' })
  if (f.languages.length > 2) {
    chips.push({ id: 'languages', label: `Languages: ${f.languages[0]}, ${f.languages[1]} +${f.languages.length - 2} more`, origin: sameSet(f.languages, defaults.languages) ? 'default' : 'temporary' })
  } else {
    for (const l of f.languages) chips.push({ id: `language:${l}`, label: `Language: ${l}`, origin: origin(f.languages, defaults.languages, l) })
  }
  for (const s of f.skills) chips.push({ id: `skill:${s}`, label: `Offers ${skillLabel(s)}`, origin: origin(f.skills, defaults.skills, s) })
  for (const e of f.experience) chips.push({ id: `experience:${e}`, label: `Members: ${labelOf(EXPERIENCE, e)}`, origin: 'temporary' })
  for (const m of f.modes) chips.push({ id: `mode:${m}`, label: `Format: ${labelOf(MODES, m)}`, origin: origin(f.modes, defaults.modes, m) })
  for (const p of f.programming) chips.push({ id: `programming:${p}`, label: `Code: ${labelOf(PROGRAMMING, p)}`, origin: 'temporary' })
  if (f.support) chips.push({ id: 'support', label: `Support: ${labelOf(SUPPORT_TYPES, f.support)}`, origin: f.support === defaults.support ? 'default' : 'temporary' })
  if (f.when) chips.push({ id: 'when', label: `Free first: ${f.when.label}`, origin: 'temporary' })
  return chips
}

export function removeChip(f: TeamFilters, chipId: string): TeamFilters {
  const [kind, value] = chipId.split(/:(.*)/s)
  switch (kind) {
    case 'query':
      return { ...f, query: '' }
    case 'place':
      return { ...f, place: '' }
    case 'languages':
      return { ...f, languages: [] }
    case 'language':
      return { ...f, languages: f.languages.filter((l) => l !== value) }
    case 'skill':
      return { ...f, skills: f.skills.filter((s) => s !== value) }
    case 'experience':
      return { ...f, experience: f.experience.filter((e) => e !== value) }
    case 'mode':
      return { ...f, modes: f.modes.filter((m) => m !== value) }
    case 'programming':
      return { ...f, programming: f.programming.filter((p) => p !== value) }
    case 'support':
      return { ...f, support: null }
    case 'when':
      return { ...f, when: null }
    default:
      return f
  }
}

/** "Explore beyond my preferences": drops everything that came from saved defaults but keeps today's own filters. */
export function exploreBeyond(f: TeamFilters, defaults: TeamFilters): TeamFilters {
  return {
    ...f,
    languages: sameSet(f.languages, defaults.languages) ? [] : f.languages,
    skills: sameSet(f.skills, defaults.skills) ? [] : f.skills,
    modes: sameSet(f.modes, defaults.modes) ? [] : f.modes,
    place: f.place === defaults.place ? '' : f.place,
    support: f.support === defaults.support ? null : f.support,
  }
}

// ───────────────────────── Saving as defaults ─────────────────────────

export interface DefaultsChange {
  readonly patch: Partial<Pick<Team, 'needs' | 'languages' | 'mode' | 'lookingFor'>>
  /** Plain-language list shown before anything is saved. */
  readonly summary: readonly string[]
}

/** What "Save as defaults" would change. Only fields that map to team defaults are ever saved. Never the text query, place or time window. */
export function defaultsChange(f: TeamFilters, team: Team): DefaultsChange {
  const patch: { needs?: SkillId[]; languages?: string[]; mode?: MeetingMode; lookingFor?: LookingFor } = {}
  const summary: string[] = []
  if (f.skills.length > 0 && !sameSet(f.skills, team.needs)) {
    patch.needs = [...f.skills]
    summary.push(`Skills you need: ${f.skills.map(skillLabel).join(', ')}`)
  }
  if (f.languages.length > 0 && !sameSet(f.languages, team.languages)) {
    patch.languages = [...f.languages]
    summary.push(`Languages: ${f.languages.join(', ')}`)
  }
  if (f.modes.length === 1 && f.modes[0] !== team.mode) {
    patch.mode = f.modes[0]
    summary.push(`Meeting format: ${labelOf(MODES, f.modes[0])}`)
  }
  // Search presets from sign-up: where to look, kind of support, and real overlap. Text and time-window filters are never saved.
  const current = team.lookingFor ?? DEFAULT_LOOKING_FOR
  const region = subregionOf(team.country)
  const scope: LookingFor['scope'] = !f.place ? 'anywhere' : f.place === `c:${team.country}` ? 'country' : region && f.place === `r:${region}` ? 'region' : current.scope
  const placeSaveable = !f.place || f.place === `c:${team.country}` || (region !== undefined && f.place === `r:${region}`)
  const next: LookingFor = { scope: placeSaveable ? scope : current.scope, support: f.support }
  if (next.scope !== current.scope || next.support !== current.support) {
    patch.lookingFor = next
    const where = next.scope === 'anywhere' ? 'anywhere' : next.scope === 'country' ? 'my country only' : 'my region'
    summary.push(`Where to look: ${where} · support: ${next.support ? labelOf(SUPPORT_TYPES, next.support) : 'any'}`)
  }
  return { patch, summary }
}

// ───────────────────────── Applying ─────────────────────────

const matchesQuery = (t: Team, q: string): boolean => {
  if (!q) return true
  const haystack = [t.name, t.city, t.number ?? '', ...t.languages, ...t.offers.map(skillLabel), ...t.tools, ...t.hardware].join(' ').toLowerCase()
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word))
}

const matchesPlace = (t: Team, place: string): boolean => {
  if (!place) return true
  const [kind, value] = place.split(':')
  return kind === 'c' ? t.country === value : subregionOf(t.country) === value
}

const modeOk = (t: Team, modes: readonly MeetingMode[]): boolean => modes.length === 0 || t.mode === 'either' || modes.includes(t.mode)

function supportOk(t: Team, support: SupportType | null, seeker: Team): boolean {
  if (!support) return true
  if (support === 'one-time') return canHelpOnce(t)
  if (support === 'recurring') return canMentorOngoing(t)
  return t.acceptingRequests && isSkillExchange(seeker, t)
}

export interface FilterContext {
  readonly seeker: Team
  readonly view: View
  readonly homeCountry: string
  readonly now: Date
}

export function applyFilters(results: readonly MatchResult[], f: TeamFilters, ctx: FilterContext): MatchResult[] {
  const home = { country: ctx.homeCountry }
  return results.filter((r) => {
    const t = r.team
    if (ctx.view === 'near' && !isNearby(home, t)) return false
    if (ctx.view === 'international' && isNearby(home, t)) return false
    if (ctx.view === 'mentors' && !canMentorOngoing(t)) return false
    if (ctx.view === 'exchange' && !isSkillExchange(ctx.seeker, t)) return false
    if (!matchesQuery(t, f.query.trim()) || !matchesPlace(t, f.place)) return false
    if (f.languages.length > 0 && !t.languages.some((l) => f.languages.some((x) => x.toLowerCase() === l.toLowerCase()))) return false
    if (f.skills.length > 0 && !f.skills.some((s) => t.offers.includes(s))) return false
    if (f.experience.length > 0 && !f.experience.includes(t.experience)) return false
    if (!modeOk(t, f.modes)) return false
    if (f.programming.length > 0 && !f.programming.includes(t.programming)) return false
    if (!supportOk(t, f.support, ctx.seeker)) return false
    return true
  })
}

/**
 * Puts teams that are free in the chosen window first (then the rest, in their existing order).
 * Busy teams are never removed: a request carries a specific time they can accept or decline.
 */
export function freeFirst(results: readonly MatchResult[], f: TeamFilters, seeker: Team): MatchResult[] {
  if (!f.when) return [...results]
  const window = { from: new Date(f.when.from), to: new Date(f.when.to) }
  const free = (r: MatchResult) => overlapBetween(seeker, r.team, window).length > 0
  const flagged = results.map((r) => ({ r, free: free(r) }))
  return [...flagged.filter((x) => x.free), ...flagged.filter((x) => !x.free)].map((x) => x.r)
}
