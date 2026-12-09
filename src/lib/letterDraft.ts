import type { LetterKind } from '../state/community/types'

/**
 * First drafts of acknowledgement letters, written in the voice of the team that was helped (it signs).
 * Only facts from TeamBridge records are stated. Anything only the receiving team can say, such as the
 * difference the help made, is left as a [[placeholder]] that must be replaced before signing.
 */

/** What a record shows happened. Every field comes from an existing TeamBridge record. */
export type ActivityFacts =
  | { readonly kind: 'connection'; readonly support: 'mentorship' | 'technical'; readonly topic: string; readonly goal: string; readonly sessions: number; readonly workedOn: readonly string[] }
  | { readonly kind: 'help'; readonly question: string; readonly markedHelpful: boolean; readonly resolution?: string }
  | { readonly kind: 'event'; readonly workshop: string; readonly date: string }
  | { readonly kind: 'parts'; readonly quantity: number; readonly part: string; readonly condition: string; readonly purpose: string }
  | { readonly kind: 'review'; readonly review: string; readonly feedbackCount: number }
  | { readonly kind: 'outreach' }

export interface DraftInput {
  readonly helper: string
  readonly helped: string
  readonly periodStart: string
  readonly periodEnd: string
  readonly facts: ActivityFacts
}

export const IMPACT_PLACEHOLDER = '[[Describe the difference this made to your team, for example what you built, learned or achieved.]]'

export const LETTER_TITLES: Readonly<Record<LetterKind, string>> = {
  mentorship: 'Acknowledgement of mentorship',
  technical: 'Acknowledgement of technical assistance',
  workshop: 'Acknowledgement of a workshop',
  outreach: 'Acknowledgement of an outreach collaboration',
  parts: 'Acknowledgement of a parts donation',
}

const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** "12 October 2026" for an ISO date or timestamp. */
export function letterDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso)
  return Number.isNaN(d.getTime()) ? iso : DATE.format(d)
}

export function letterPeriod(start: string, end: string): string {
  return start === end ? `on ${letterDate(start)}` : `between ${letterDate(start)} and ${letterDate(end)}`
}

/** A note used mid-sentence: no full stop, and a lower-case start unless it begins with an acronym. */
const phrase = (text: string): string => {
  const t = text.trim().replace(/[.\s]+$/, '')
  return /^[A-Z][a-z]/.test(t) ? `${t[0].toLowerCase()}${t.slice(1)}` : t
}
const listOf = (items: readonly string[]): string => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`)

const quote = (text: string): string => `“${text.trim().replace(/[.\s]+$/, '')}”`
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

export function letterKindFor(facts: ActivityFacts): LetterKind {
  switch (facts.kind) {
    case 'connection': return facts.support
    case 'event': return 'workshop'
    case 'parts': return 'parts'
    case 'outreach': return 'outreach'
    default: return 'technical'
  }
}

function activityParagraph({ helper, facts, periodStart, periodEnd }: DraftInput): string {
  const when = letterPeriod(periodStart, periodEnd)
  switch (facts.kind) {
    case 'connection': {
      const lines = [`${helper} worked with our team on ${facts.topic.toLowerCase()} ${when}. Our shared goal was ${quote(facts.goal)}.`]
      if (facts.sessions > 0) lines.push(`Our teams held ${plural(facts.sessions, 'confirmed session', 'confirmed sessions')} together.`)
      if (facts.workedOn.length > 0) lines.push(`Together we worked on ${listOf(facts.workedOn.map(phrase))}.`)
      return lines.join(' ')
    }
    case 'help':
      return `${when[0].toUpperCase()}${when.slice(1)}, we asked on the TeamBridge Help Board: ${quote(facts.question)}. ${helper} answered with practical guidance${facts.markedHelpful ? ', which we marked as helpful' : ''}.${facts.resolution ? ` The problem was resolved: ${facts.resolution.trim().replace(/\s+$/, '')}` : ''}`
    case 'event':
      return `${helper} hosted the workshop ${quote(facts.workshop)} on ${letterDate(facts.date)}, which members of our team attended.`
    case 'parts':
      return `${helper} donated ${facts.quantity} × ${facts.part}${facts.part.trim().endsWith(')') ? ', ' : ' ('}${facts.condition.toLowerCase()}${facts.part.trim().endsWith(')') ? '' : ')'} to our team through the TeamBridge Parts Bank. ${when.startsWith('on ') ? `We received them ${when}` : `They were handed over ${when}`}. ${facts.purpose.trim() ? `We are using them for this purpose: ${quote(facts.purpose)}.` : 'We are using them for [[what your team is using the parts for]].'}`
    case 'review':
      return `${helper} gave our team structured feedback on our design review ${quote(facts.review)} ${when}${facts.feedbackCount > 1 ? `, in ${facts.feedbackCount} separate responses` : ''}.`
    case 'outreach':
      return `[[Describe the outreach activity you carried out together with ${helper}, when it happened and who it reached.]]`
  }
}

const OPENING: Readonly<Record<LetterKind, string>> = {
  mentorship: 'the mentorship our team received from',
  technical: 'the technical assistance our team received from',
  workshop: 'the workshop our team attended, hosted by',
  outreach: 'the outreach collaboration between our team and',
  parts: 'the parts donated to our team by',
}

/** A complete first draft: title and body, paragraphs separated by blank lines. */
export function draftLetter(input: DraftInput): { readonly kind: LetterKind; readonly title: string; readonly body: string } {
  const kind = letterKindFor(input.facts)
  const body = [
    `On behalf of ${input.helped}, we are pleased to acknowledge ${OPENING[kind]} ${input.helper}.`,
    activityParagraph(input),
    IMPACT_PLACEHOLDER,
    kind === 'parts'
      ? `We are grateful to ${input.helper} for sharing these parts with our team. This letter describes our own experience.`
      : `We are grateful to ${input.helper} for their time and generosity. This letter describes our own experience of working with them.`,
  ].join('\n\n')
  return { kind, title: LETTER_TITLES[kind], body }
}

/** Paragraphs of a letter body, ignoring extra blank lines. */
export const paragraphs = (body: string): string[] => body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
