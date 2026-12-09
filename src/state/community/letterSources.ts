import { skillLabel } from '../../data/options'
import { draftLetter } from '../../lib/letterDraft'
import type { ActivityFacts } from '../../lib/letterDraft'
import type { AppState } from '../../types'
import { findTeam } from '../selectors'
import { CONDITION_LABELS, offerFor } from './selectors'
import type { LetterKind, LetterSource } from './types'

/** A TeamBridge record showing this team helped another team: what a letter request cites. */
export interface LetterSourceOption {
  readonly key: string
  readonly source: LetterSource
  readonly recipientTeamId: string
  readonly kind: LetterKind
  readonly label: string
  readonly periodStart: string
  readonly periodEnd: string
  readonly facts: ActivityFacts
}

const dayOf = (iso: string): string => iso.slice(0, 10)
const today = (now: Date): string => now.toISOString().slice(0, 10)
const earlier = (a: string, b: string): string => (a < b ? a : b)

function connectionSources(state: AppState, team: string, now: Date): LetterSourceOption[] {
  return state.connections.filter((c) => (c.fromTeamId === team || c.toTeamId === team) && ['active', 'paused', 'completed'].includes(c.status)).map((c) => {
    const other = c.fromTeamId === team ? c.toTeamId : c.fromTeamId
    const sessions = state.meetings.filter((m) => m.connectionId === c.id && m.status === 'confirmed' && Date.parse(m.startsAt) < now.getTime()).length
    const support = c.supportType === 'recurring' ? 'mentorship' as const : 'technical' as const
    // The help ran from when the connection became active (or was created) to when it was completed.
    const began = c.history.find((h) => h.status === 'active')?.at ?? c.createdAt
    const ended = c.status === 'completed' ? [...c.history].reverse().find((h) => h.status === 'completed')?.at : undefined
    const end = earlier(dayOf(ended ?? now.toISOString()), today(now))
    return {
      key: `connection:${c.id}`, source: { kind: 'connection', id: c.id }, recipientTeamId: other, kind: support,
      label: `${support === 'mentorship' ? 'Mentorship' : 'Connection'} · ${skillLabel(c.topic)}`,
      periodStart: earlier(dayOf(began), end), periodEnd: end,
      facts: { kind: 'connection', support, topic: skillLabel(c.topic), goal: c.sharedGoal || c.goal, sessions, workedOn: c.checkIns.filter((x) => x.workedOn.trim()).slice(-2).map((x) => x.workedOn) },
    }
  })
}

function helpSources(state: AppState, team: string): LetterSourceOption[] {
  return state.helpRequests.filter((h) => h.teamId !== team).flatMap((h) => {
    const replies = state.helpResponses.filter((r) => r.requestId === h.id && r.teamId === team && r.kind === 'reply')
    if (replies.length === 0) return []
    const first = replies[0]
    return [{
      key: `help:${h.id}`, source: { kind: 'help', id: h.id }, recipientTeamId: h.teamId, kind: 'technical' as const,
      label: `Help Board · ${h.title}`, periodStart: dayOf(first.createdAt), periodEnd: dayOf(replies.at(-1)!.createdAt),
      facts: { kind: 'help', question: h.title, markedHelpful: replies.some((r) => r.helpful || h.acceptedResponseId === r.id), resolution: h.resolutionSummary },
    }]
  })
}

function eventSources(state: AppState, team: string, now: Date): LetterSourceOption[] {
  return state.events.filter((e) => e.hostTeamId === team && e.status === 'approved' && Date.parse(e.startsAt) < now.getTime()).flatMap((e) =>
    state.registrations.filter((r) => r.eventId === e.id && r.status === 'going' && r.teamId !== team).map((r) => ({
      key: `event:${e.id}:${r.teamId}`, source: { kind: 'event' as const, id: e.id }, recipientTeamId: r.teamId, kind: 'workshop' as const,
      label: `Workshop · ${e.topic}`, periodStart: dayOf(e.startsAt), periodEnd: dayOf(e.startsAt),
      facts: { kind: 'event' as const, workshop: e.topic, date: e.startsAt },
    })))
}

function partsSources(state: AppState, team: string): LetterSourceOption[] {
  return state.community.requests.filter((r) => r.status === 'received' && offerFor(state, r.offerId)?.teamId === team).map((r) => {
    const offer = offerFor(state, r.offerId)!
    const at = dayOf(r.receivedAt ?? r.createdAt)
    return {
      key: `parts:${r.id}`, source: { kind: 'parts', id: r.id }, recipientTeamId: r.teamId, kind: 'parts' as const,
      label: `Parts Bank · ${r.quantity} × ${offer.name}`, periodStart: at, periodEnd: at,
      facts: { kind: 'parts', quantity: r.quantity, part: offer.name, condition: CONDITION_LABELS[offer.condition], purpose: r.purpose },
    }
  })
}

function reviewSources(state: AppState, team: string): LetterSourceOption[] {
  return state.season.reviews.filter((r) => r.teamId !== team).flatMap((r) => {
    const posts = r.feedback.filter((p) => p.teamId === team && p.kind === 'feedback')
    if (posts.length === 0) return []
    return [{
      key: `review:${r.id}`, source: { kind: 'review' as const, id: r.id }, recipientTeamId: r.teamId, kind: 'technical' as const,
      label: `Design review · ${r.title}`, periodStart: dayOf(posts[0].at), periodEnd: dayOf(posts.at(-1)!.at),
      facts: { kind: 'review' as const, review: r.title, feedbackCount: posts.length },
    }]
  })
}

/**
 * Every record that shows `team` helping another verified team, newest first, minus those that already
 * have a letter waiting or signed. The database checks the same links again when the request is sent.
 */
export function letterSources(state: AppState, team: string, now: Date = new Date()): LetterSourceOption[] {
  const taken = new Set(state.community.letters.filter((l) => l.requesterTeamId === team && (l.status === 'requested' || l.status === 'signed') && l.source)
    .map((l) => `${l.source!.kind}:${l.source!.id}:${l.recipientTeamId}`))
  const verified = (id: string) => findTeam(state, id)?.verification !== 'pending' && findTeam(state, id)?.verification !== 'suspended' && Boolean(findTeam(state, id))
  return [...connectionSources(state, team, now), ...helpSources(state, team), ...eventSources(state, team, now), ...partsSources(state, team), ...reviewSources(state, team)]
    .filter((s) => verified(s.recipientTeamId) && !taken.has(`${s.source.kind}:${s.source.id}:${s.recipientTeamId}`))
    .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd))
}

/** The first draft for a source, in the receiving team's voice. */
export function draftFor(state: AppState, team: string, option: LetterSourceOption) {
  return draftLetter({
    helper: findTeam(state, team)?.name ?? 'Our partner team',
    helped: findTeam(state, option.recipientTeamId)?.name ?? 'our team',
    periodStart: option.periodStart,
    periodEnd: option.periodEnd,
    facts: option.facts,
  })
}
