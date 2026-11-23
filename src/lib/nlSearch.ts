import { LANGUAGES, skillLabel } from '../data/options'
import type { Difficulty, MeetingMode, SkillId, SupportType, Team } from '../types'
import { addDaysToDate, dateInputValue, weekdayIndex, zonedToUtc } from './time'
import { EMPTY_FILTERS } from './filters'
import type { TeamFilters, WhenWindow } from './filters'

/**
 * A transparent, local, rule-based search helper.
 *
 * It does not call any AI service and does not answer questions about FTC. It only turns a
 * sentence into visible filters over the demonstration records, and says what it understood.
 * Anything it cannot recognise is reported back instead of guessed.
 */

export type SearchTarget = 'teams' | 'workshops' | 'help'

export interface FollowUp {
  readonly question: string
  readonly options: readonly { readonly label: string; readonly skills: readonly SkillId[] }[]
}

export interface SearchIntent {
  readonly input: string
  readonly target: SearchTarget
  readonly languages: readonly string[]
  readonly skills: readonly SkillId[]
  readonly support: SupportType | null
  readonly modes: readonly MeetingMode[]
  readonly difficulty: Difficulty | null
  readonly when: WhenWindow | null
  readonly text: string
  /** The person asked for this to be remembered. We still ask before changing saved defaults. */
  readonly remember: boolean
  /** One line per thing understood, shown to the person so they can correct it. */
  readonly understood: readonly string[]
  readonly followUp?: FollowUp
  /** Set when the sentence is outside what the helper does (for example a rules question). */
  readonly unsupported?: string
}

const SKILL_PATTERNS: readonly { readonly id: SkillId; readonly re: RegExp }[] = [
  { id: 'java', re: /\bjava\b/i },
  { id: 'blocks', re: /\bblocks?\b(?!\s+of)/i },
  { id: 'autonomous', re: /\b(autonomous|autonomy|auton|autos?)\b/i },
  { id: 'vision', re: /\b(vision|april\s?tags?|opencv|limelight|camera)\b/i },
  { id: 'cad', re: /\b(cad|onshape|fusion\s?360|solidworks)\b/i },
  { id: 'mechanical', re: /\b(mechanical|drivetrain|linear slides?|lifts?|intake|mechanisms?)\b/i },
  { id: 'electronics', re: /\b(electronics?|wiring|control hub|sensors?|power distribution)\b/i },
  { id: 'troubleshooting', re: /\b(troubleshoot\w*|diagnos\w*|disconnects?)\b/i },
  { id: 'organization', re: /\b(organi[sz]ation|team structure|roles|onboarding|season planning)\b/i },
  { id: 'outreach', re: /\b(outreach|sponsors?|sponsorship|fundrais\w*)\b/i },
  { id: 'documentation', re: /\b(portfolio|documentation|judging|interviews?)\b/i },
  { id: 'strategy', re: /\b(strategy|scouting|driver practice|driving)\b/i },
  { id: 'basics', re: /\b(rookie|getting started|basics?|first season)\b/i },
]

const STOPWORDS = new Set(
  'a an and any are as at be by can could do find for from get have help i in is it looking me my need of on or our please search show some team teams that the their this to us we with would you want who what'.split(' '),
)

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const

const startOfDay = (date: string, tz: string) => zonedToUtc(date, '00:00', tz)

function parseWhen(text: string, now: Date, tz: string): { when: WhenWindow | null; matched?: string } {
  const lower = text.toLowerCase()
  const today = dateInputValue(now, tz)
  const dow = weekdayIndex(today)
  const nowIso = now.toISOString()

  if (/\bthis weekend\b|\bover the weekend\b|\bthe weekend\b/.test(lower)) {
    const satOffset = dow === 6 ? 0 : dow === 0 ? -1 : 6 - dow
    const sat = addDaysToDate(today, satOffset)
    const from = satOffset <= 0 ? nowIso : startOfDay(sat, tz)
    return { when: { label: 'This weekend', from, to: startOfDay(addDaysToDate(sat, 2), tz) }, matched: 'this weekend' }
  }
  if (/\btomorrow\b/.test(lower)) {
    const d = addDaysToDate(today, 1)
    return { when: { label: 'Tomorrow', from: startOfDay(d, tz), to: startOfDay(addDaysToDate(d, 1), tz) }, matched: 'tomorrow' }
  }
  if (/\btoday\b|\btonight\b/.test(lower)) {
    return { when: { label: 'Today', from: nowIso, to: startOfDay(addDaysToDate(today, 1), tz) }, matched: 'today' }
  }
  if (/\bnext week\b/.test(lower)) {
    const monday = addDaysToDate(today, ((8 - dow) % 7) || 7)
    return { when: { label: 'Next week', from: startOfDay(monday, tz), to: startOfDay(addDaysToDate(monday, 7), tz) }, matched: 'next week' }
  }
  if (/\bthis week\b/.test(lower)) {
    const toSunday = (7 - dow) % 7
    return { when: { label: 'This week', from: nowIso, to: startOfDay(addDaysToDate(today, toSunday + 1), tz) }, matched: 'this week' }
  }
  const named = WEEKDAYS.findIndex((name) => new RegExp(`\\b(on |next |this )?${name}s?\\b`).test(lower))
  if (named >= 0) {
    const ahead = (named - dow + 7) % 7 || 7
    const d = addDaysToDate(today, ahead)
    return {
      when: { label: WEEKDAYS[named][0].toUpperCase() + WEEKDAYS[named].slice(1), from: startOfDay(d, tz), to: startOfDay(addDaysToDate(d, 1), tz) },
      matched: WEEKDAYS[named],
    }
  }
  return { when: null }
}

function detectLanguages(text: string, known: readonly string[]): string[] {
  return known.filter((name) => new RegExp(`\\b${name}\\b`, 'i').test(text))
}

const RULES_QUESTION = /\b(is it legal|are we allowed|is it allowed|penalt(y|ies)|game manual|what does rule|rule [a-z]\d|score(s|d)? (for|when)|ruling)\b/i

export function parseSearch(input: string, ctx: { readonly team: Team; readonly now: Date; readonly knownLanguages?: readonly string[] }): SearchIntent {
  const text = input.trim()
  const base: SearchIntent = {
    input: text,
    target: 'teams',
    languages: [],
    skills: [],
    support: null,
    modes: [],
    difficulty: null,
    when: null,
    text: '',
    remember: false,
    understood: [],
  }
  if (!text) return { ...base, followUp: { question: 'What are you looking for? For example a team, a workshop or an open help request.', options: [] } }
  if (RULES_QUESTION.test(text)) {
    return { ...base, unsupported: 'This helper only filters teams, workshops and help requests. It cannot answer rules questions. Use the official FIRST sources and the Q&A forum for rulings.' }
  }

  const understood: string[] = []
  const lower = text.toLowerCase()

  let target: SearchTarget = 'teams'
  if (/\b(workshops?|webinars?|training|classes|class|events?)\b/.test(lower)) target = 'workshops'
  else if (/\b(help requests?|help board|open requests?|posted|posts)\b/.test(lower)) target = 'help'
  if (target !== 'teams') understood.push(`Looking for ${target === 'workshops' ? 'workshops and events' : 'help requests'}`)

  const skills = SKILL_PATTERNS.filter((p) => p.re.test(text)).map((p) => p.id)
  if (skills.length) understood.push(`Topic: ${skills.map(skillLabel).join(', ')}`)

  const languages = detectLanguages(text, [...new Set([...(ctx.knownLanguages ?? []), ...LANGUAGES])])
  if (languages.length) understood.push(`Language: ${languages.join(', ')}`)

  let support: SupportType | null = null
  if (/\b(swap|exchange|trade skills)\b/.test(lower)) support = 'exchange'
  else if (/\b(mentor\w*|ongoing|recurring|all season|season-long|regular)\b/.test(lower)) support = 'recurring'
  else if (/\b(review|one[- ]time|one[- ]off|quick|single|a question|unblock)\b/.test(lower)) support = 'one-time'
  if (support) understood.push(`Kind of support: ${support === 'one-time' ? 'one-time help' : support === 'recurring' ? 'ongoing mentorship' : 'skill exchange'}`)

  const modes: MeetingMode[] = []
  if (/\b(remote|online|virtual|video call)\b/.test(lower)) modes.push('remote')
  else if (/\b(in[- ]person|face to face|local)\b/.test(lower)) modes.push('in-person')
  if (modes.length) understood.push(`Format: ${modes[0] === 'remote' ? 'remote' : 'in person'}`)

  let difficulty: Difficulty | null = null
  if (/\b(beginner|intro\w*|basic|rookie)\b/.test(lower)) difficulty = 'beginner'
  else if (/\badvanced\b/.test(lower)) difficulty = 'advanced'
  else if (/\bintermediate\b/.test(lower)) difficulty = 'intermediate'
  if (difficulty && target === 'workshops') understood.push(`Difficulty: ${difficulty}`)

  const { when, matched } = parseWhen(text, ctx.now, ctx.team.timeZone)
  if (when) understood.push(`When: ${when.label}, teams free then are listed first; nobody is hidden (in ${ctx.team.timeZone})`)

  const remember = /\b(always|from now on|by default|remember|save (this|that|it)|permanently|going forward)\b/.test(lower)

  const used = [...skills.map((s) => SKILL_PATTERNS.find((p) => p.id === s)?.re), ...languages.map((l) => new RegExp(`\\b${l}\\b`, 'i'))]
  let rest = lower
  for (const re of used) if (re) rest = rest.replace(new RegExp(re.source, 'gi'), ' ')
  if (matched) rest = rest.replace(matched, ' ')
  const leftovers = rest
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w) && !/^(speaking|review|code|weekend|find|team|teams|workshop|workshops|event|events)$/.test(w))
  const structured = skills.length + languages.length + (support ? 1 : 0) + modes.length + (when ? 1 : 0) + (difficulty ? 1 : 0)
  const textQuery = structured === 0 && target === 'teams' ? leftovers.join(' ') : ''
  if (textQuery) understood.push(`Matching the words “${textQuery}” against names, places and tools`)

  const needsFollowUp = target === 'teams' && structured === 0 && !textQuery
  const followUp: FollowUp | undefined = needsFollowUp
    ? {
        question: 'What do you need help with? Pick a topic and I will filter teams.',
        options: [
          { label: 'Java or autonomous code', skills: ['java', 'autonomous'] },
          { label: 'CAD or mechanical design', skills: ['cad', 'mechanical'] },
          { label: 'Electronics and wiring', skills: ['electronics'] },
          { label: 'Outreach and sponsors', skills: ['outreach'] },
        ],
      }
    : undefined

  return { input: text, target, languages, skills, support, modes, difficulty, when, text: textQuery, remember, understood, followUp }
}

/**
 * Applies an intent to today's temporary filters. Only the dimensions the person actually mentioned are
 * replaced; everything else keeps whatever the filters (and therefore the saved defaults) already said.
 */
export function applyIntentToFilters(current: TeamFilters, intent: SearchIntent): TeamFilters {
  return {
    ...current,
    query: intent.text || current.query,
    languages: intent.languages.length ? intent.languages : current.languages,
    skills: intent.skills.length ? intent.skills : current.skills,
    modes: intent.modes.length ? intent.modes : current.modes,
    support: intent.support ?? current.support,
    when: intent.when ?? current.when,
  }
}

/** Starting point for a fresh natural-language search: saved defaults give context, but the sentence wins. */
export const baseForSearch = (defaults: TeamFilters): TeamFilters => ({ ...EMPTY_FILTERS, place: defaults.place, languages: defaults.languages, skills: defaults.skills, modes: defaults.modes, support: defaults.support })
