import { describe, expect, it } from 'vitest'
import { windowsFor } from './availability'
import { DEMO_TEAMS, UFORCE } from '../test/fixtures/teams'
import type { Team } from '../types'
import { EMPTY_FILTERS, applyFilters, defaultFiltersFor, freeFirst, defaultsChange, exploreBeyond, filterChips, filtersEqual, removeChip } from './filters'
import { canHelpOnce, canMentorOngoing, isNearby, isSkillExchange, matchTeam, rankTeams, recommend, supportAvailability, topReasons } from './matching'

const AT = new Date('2026-11-09T09:00:00Z')
const team = (id: string): Team => {
  const t = DEMO_TEAMS.find((x) => x.id === id)
  if (!t) throw new Error(`missing demo team ${id}`)
  return t
}

const rookie: Team = {
  ...UFORCE,
  id: 'rookie',
  name: 'Desert Sparks',
  kind: 'user',
  seasonsActive: 0,
  experience: 'rookie',
  country: 'AE',
  city: 'Abu Dhabi',
  timeZone: 'Asia/Dubai',
  languages: ['English', 'Arabic'],
  programming: 'onbot-java',
  offers: [],
  needs: ['java', 'basics', 'cad'],
  schedule: { windows: windowsFor(['sat'], '15:00', '18:00'), exceptions: [] },
  capacity: 0,
  placeholderProfile: false,
}

describe('matching explanations', () => {
  it('only claims schedule overlap that really exists', () => {
    const good = matchTeam(rookie, team('savanna-circuit'), AT)
    expect(good.overlap.hasOverlap).toBe(true)
    expect(good.reasons.find((r) => r.kind === 'availability')?.text).toMatch(/^Available together Saturday 15:00–18:00 Abu Dhabi/)

    const far = matchTeam(rookie, team('pacific-pulse'), AT)
    expect(far.overlap.hasOverlap).toBe(false)
    expect(far.reasons.some((r) => r.kind === 'availability')).toBe(false)
    expect(far.cautions.join(' ')).toMatch(/No overlapping availability/)
    expect(far.cautions.join(' ')).toMatch(/asynchronous help/)
  })

  it('ranks real overlap above a shared weekday with no overlap', () => {
    const ranked = rankTeams(rookie, [team('pacific-pulse'), team('savanna-circuit')], AT)
    expect(ranked[0].team.id).toBe('savanna-circuit')
  })

  it('flags no shared language and does not call it a match', () => {
    const r = matchTeam(rookie, team('kansai-kinematics'), AT)
    expect(r.sharedLanguages).toHaveLength(0)
    expect(r.cautions).toContain('No shared language listed')
    expect(r.reasons.some((x) => x.kind === 'language')).toBe(false)
  })

  it('keeps ongoing capacity and one-time help separate', () => {
    const nile = team('nile-gearworks')
    expect(canMentorOngoing(nile)).toBe(false)
    expect(canHelpOnce(nile)).toBe(true)
    expect(matchTeam(rookie, nile, AT).reasons.some((r) => r.text === 'Ongoing mentoring is full, but open to one-time questions')).toBe(true)
    expect(supportAvailability(nile, 'one-time').ok).toBe(true)
    const recurring = supportAvailability(nile, 'recurring')
    expect(recurring.ok).toBe(false)
    expect(recurring.reason).toMatch(/one-time question/)
  })

  it('honours paused mentoring and rookies who take no questions', () => {
    const paused: Team = { ...team('savanna-circuit'), mentoringPaused: true }
    expect(canMentorOngoing(paused)).toBe(false)
    expect(supportAvailability(paused, 'recurring').reason).toMatch(/paused/)
    expect(supportAvailability(team('turia-robotics'), 'one-time').ok).toBe(false)
  })

  it('separates hardware and software relevance from skills', () => {
    const r = matchTeam({ ...rookie, hardware: ['goBILDA'], tools: ['Road Runner'], programming: 'android-studio' }, team('savanna-circuit'), AT)
    const code = r.reasons.filter((x) => x.kind === 'code').map((x) => x.text)
    expect(code.length).toBeGreaterThan(0)
    expect(code.join(' ')).toMatch(/Java|goBILDA|Road Runner/)
  })

  it('warns about stale availability and inactivity instead of hiding the team', () => {
    const stale: Team = { ...team('carpathian-bots'), availabilityConfirmedAt: '2026-06-01T00:00:00Z', lastActiveAt: '2026-09-01T00:00:00Z' }
    const r = matchTeam(rookie, stale, AT)
    expect(r.cautions.some((c) => c.startsWith('Availability last confirmed'))).toBe(true)
    expect(r.cautions.some((c) => c.startsWith('Last active'))).toBe(true)
  })

  it('does not use awards or results', () => {
    const awarded = { ...team('savanna-circuit'), awards: ['Winner'] } as Team
    expect(matchTeam(rookie, awarded, AT).score).toBe(matchTeam(rookie, team('savanna-circuit'), AT).score)
  })

  it('shows most specific reasons first, without mode noise', () => {
    const r = matchTeam(rookie, team('savanna-circuit'), AT)
    expect(topReasons(r, 4).every((x) => x.kind !== 'mode')).toBe(true)
    expect(topReasons(r, 4)[0].kind).toBe('help')
  })

  it('classifies nearby teams and skill exchanges', () => {
    expect(isNearby(rookie, team('falcon-forge'))).toBe(true)
    expect(isNearby(rookie, team('lone-star-linkage'))).toBe(false)
    expect(isSkillExchange({ ...rookie, offers: ['java'], needs: ['cad'] }, team('jade-axis'))).toBe(true)
  })

  it('recommends only teams that can help, split by distance', () => {
    const recs = recommend(rookie, DEMO_TEAMS, 3, AT)
    expect(recs.nearby.every((r) => isNearby(rookie, r.team))).toBe(true)
    expect(recs.international.every((r) => !isNearby(rookie, r.team))).toBe(true)
    expect([...recs.nearby, ...recs.international].every((r) => r.reasons.some((x) => x.kind === 'help' || x.kind === 'exchange'))).toBe(true)
  })
})

describe('temporary filters versus saved defaults', () => {
  const ctx = (view: 'all' | 'near' | 'international' | 'mentors' | 'exchange' = 'all') => ({ seeker: rookie, view, homeCountry: rookie.country, now: AT })
  const ranked = rankTeams(rookie, DEMO_TEAMS, AT)

  it('starts from the team defaults', () => {
    const d = defaultFiltersFor(rookie)
    expect(d.skills).toEqual(rookie.needs)
    expect(d.languages).toEqual(rookie.languages)
    expect(d.modes).toEqual([])
  })

  it('presets filters from the sign-up answers (where to look, kind of help, real overlap)', () => {
    const everywhere = defaultFiltersFor(rookie)
    expect(everywhere).toMatchObject({ place: '', support: null })
    const tuned: Team = { ...rookie, lookingFor: { scope: 'region', support: 'one-time' } }
    const d = defaultFiltersFor(tuned)
    expect(d).toMatchObject({ place: 'r:mena', support: 'one-time' })
    expect(defaultFiltersFor({ ...rookie, lookingFor: { scope: 'country', support: null } }).place).toBe('c:AE')
    // Presets show as "from defaults", are removable, and can be set aside for one search.
    const chips = filterChips(d, d)
    expect(chips.filter((c) => ['place', 'support'].includes(c.id)).every((c) => c.origin === 'default')).toBe(true)
    const wide = exploreBeyond(d, d)
    expect(wide).toMatchObject({ place: '', support: null })
    // Only presets that match the team's own place can be saved back; changing nothing saves nothing.
    expect(defaultsChange(d, tuned).summary).toEqual([])
    const changed = defaultsChange({ ...d, place: '' }, tuned)
    expect(changed.patch.lookingFor).toEqual({ scope: 'anywhere', support: 'one-time' })
    // A one-off place such as Kenya is not saved as a preset.
    expect(defaultsChange({ ...d, place: 'c:KE' }, tuned).patch.lookingFor).toBeUndefined()
  })

  it('filters by language and skill, and lists free teams first for a time window', () => {
    const spanish = applyFilters(ranked, { ...EMPTY_FILTERS, languages: ['Spanish'] }, ctx())
    expect(spanish.length).toBeGreaterThan(0)
    expect(spanish.every((r) => r.team.languages.includes('Spanish'))).toBe(true)

    const java = applyFilters(ranked, { ...EMPTY_FILTERS, skills: ['java'] }, ctx())
    expect(java.every((r) => r.team.offers.includes('java'))).toBe(true)

    const saturday = { label: 'This weekend', from: '2026-11-13T20:00:00.000Z', to: '2026-11-15T20:00:00.000Z' }
    // A time window never hides anyone: free teams are listed first and busy ones follow.
    const filters = { ...EMPTY_FILTERS, when: saturday }
    const all = applyFilters(ranked, filters, ctx())
    expect(all.map((r) => r.team.id)).toContain('pacific-pulse')
    const ordered = freeFirst(all, filters, rookie).map((r) => r.team.id)
    expect(ordered).toHaveLength(all.length)
    expect(ordered.indexOf('savanna-circuit')).toBeLessThan(ordered.indexOf('pacific-pulse'))
  })

  it('filters by support kind using separate capacities', () => {
    const recurring = applyFilters(ranked, { ...EMPTY_FILTERS, support: 'recurring' }, ctx())
    expect(recurring.every((r) => canMentorOngoing(r.team))).toBe(true)
    expect(recurring.map((r) => r.team.id)).not.toContain('nile-gearworks')
    const oneTime = applyFilters(ranked, { ...EMPTY_FILTERS, support: 'one-time' }, ctx())
    expect(oneTime.map((r) => r.team.id)).toContain('nile-gearworks')
  })

  it('"explore beyond" widens a search without touching anything saved', () => {
    const defaults = defaultFiltersFor(rookie)
    const narrowed = { ...defaults, query: 'savanna' }
    const widened = exploreBeyond(narrowed, defaults)
    expect(widened.skills).toEqual([])
    expect(widened.languages).toEqual([])
    expect(widened.query).toBe('savanna')
    expect(rookie.needs).toEqual(['java', 'basics', 'cad'])
  })

  it('labels chips as default or temporary and removes them individually', () => {
    const defaults = defaultFiltersFor(rookie)
    const today = { ...defaults, skills: ['vision' as const], when: { label: 'Tomorrow', from: '2026-11-10T00:00:00Z', to: '2026-11-11T00:00:00Z' } }
    const chips = filterChips(today, defaults)
    expect(chips.find((c) => c.id === 'language:English')?.origin).toBe('default')
    expect(chips.find((c) => c.id === 'skill:vision')?.origin).toBe('temporary')
    expect(chips.find((c) => c.id === 'when')?.origin).toBe('temporary')
    expect(removeChip(today, 'when').when).toBeNull()
    expect(removeChip(today, 'language:Arabic').languages).toEqual(['English'])
    expect(filtersEqual(defaults, defaults)).toBe(true)
  })

  it('groups many languages into one removable chip', () => {
    const many = { ...EMPTY_FILTERS, languages: ['English', 'Hindi', 'Marathi', 'Urdu'] }
    const chips = filterChips(many, many)
    expect(chips.filter((c) => c.id.startsWith('language'))).toHaveLength(1)
    expect(chips[0].label).toBe('Languages: English, Hindi +2 more')
    expect(removeChip(many, 'languages').languages).toEqual([])
  })

  it('saves only defaults-shaped fields, and only when asked', () => {
    const defaults = defaultFiltersFor(rookie)
    const today = { ...defaults, skills: ['vision' as const], languages: ['Spanish'], query: 'texas', when: { label: 'Tomorrow', from: 'x', to: 'y' }, modes: ['remote' as const] }
    const change = defaultsChange(today, rookie)
    expect(Object.keys(change.patch).sort()).toEqual(['languages', 'mode', 'needs'])
    expect(change.patch.needs).toEqual(['vision'])
    expect(change.summary).toHaveLength(3)
    expect(defaultsChange(defaults, rookie).summary).toEqual([])
  })
})
