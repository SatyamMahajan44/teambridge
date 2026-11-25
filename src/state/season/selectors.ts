import { expandSchedule, fitsAvailability } from '../../lib/availability'
import { canHelpOnce, matchTeam } from '../../lib/matching'
import { addDaysToDate, dateInputValue, formatTimeInZone, weekdayNameInZone, zonedToUtc } from '../../lib/time'
import type { Connection, AppState, HelpRequest, SkillId, Team } from '../../types'
import { isBlockedBetween } from '../selectors'
import type { BuildCircle, CircleSlot, DesignReview, FollowupSource, Journey, ReviewCategory, ReviewStatus } from './types'

export const REVIEW_CATEGORIES: Record<ReviewCategory, string> = {
  mechanical: 'Mechanical design', cad: 'CAD and manufacturability', programming: 'Programming and software architecture',
  autonomous: 'Autonomous and controls', electronics: 'Electronics', reliability: 'Testing and reliability',
}
export const isReviewableHelp = (h: HelpRequest) => ['programming', 'cad', 'electronics', 'troubleshooting'].includes(h.category)

export const REVIEW_SKILLS: Record<ReviewCategory, SkillId[]> = {
  mechanical: ['mechanical', 'cad'], cad: ['cad', 'mechanical'], programming: ['java', 'blocks', 'basics'],
  autonomous: ['autonomous', 'vision', 'java'], electronics: ['electronics'], reliability: ['mechanical', 'electronics', 'strategy'],
}
export const REVIEW_STATUS: Record<ReviewStatus, string> = {
  draft: 'Draft', open: 'Open for feedback', reviewing: 'Reviewing', testing: 'Testing changes', completed: 'Completed', archived: 'Archived',
}
export const REVIEW_TRANSITIONS: Record<ReviewStatus, ReviewStatus[]> = {
  draft: ['open'], open: ['reviewing', 'testing', 'completed', 'archived'], reviewing: ['testing', 'completed', 'archived'],
  testing: ['reviewing', 'completed', 'archived'], completed: ['open', 'archived'], archived: ['open'],
}

export function canSeeReview(r: DesignReview, account: string): boolean {
  return r.teamId === account || (r.status !== 'draft' && (r.visibility === 'public' || r.invited.some((i) => i.teamId === account)))
}

export const publicReview = (r: DesignReview): boolean => r.visibility === 'public' && r.status !== 'draft' && r.status !== 'archived'
export const reviewAcceptsFeedback = (r: DesignReview): boolean => ['open', 'reviewing', 'testing'].includes(r.status)
export const reviewHref = (id: string) => `/collaborate/reviews/${id}`
export const circleHref = (id: string) => `/collaborate/circles/${id}`
export const topicHref = (id: string) => `/learn/topics/${id}`
export const journeyHref = (id?: string) => id ? `/learn/journey#${id}` : '/learn/journey'
export const followupHref = (id: string) => `/collaborate/follow-ups/${id}`

/** How many teams are in the circle, including ones the viewer cannot see. */
export const circleSize = (c: Pick<BuildCircle, 'members' | 'memberCount'>): number => Math.max(c.memberCount ?? 0, c.members.length)

export const canSeeCircleWorkspace = (c: BuildCircle, account: string): boolean => c.members.includes(account)
export const circleDiscussion = (c: BuildCircle, account: string) => canSeeCircleWorkspace(c, account) ? c.posts : null

export function attendanceFor(state: AppState, circle: BuildCircle, slot: CircleSlot) {
  const result = { available: [] as string[], yes: [] as string[], no: [] as string[], pending: [] as string[] }
  for (const id of circle.members) {
    const team = state.teams.find((t) => t.id === id)
    if (team && fitsAvailability(team, slot.startsAt, slot.durationMinutes)) result.available.push(id)
    const answer = slot.responses[id] ?? 'pending'
    result[answer].push(id)
  }
  return result
}

export function suggestedCircleSlots(teams: readonly Team[], now: Date, minutes = 60) {
  const until = new Date(now.getTime() + 14 * 86_400_000)
  const schedules = teams.map((team) => expandSchedule(team, now, until))
  const duration = minutes * 60_000
  const candidates = [...new Set(schedules.flatMap((blocks) => blocks.map(({ start }) => Math.max(start, now.getTime()))))]
  return candidates.filter((start) => start + duration <= until.getTime()).map((start) => ({
    startsAt: new Date(start).toISOString(),
    available: schedules.filter((blocks) => blocks.some((b) => b.start <= start && b.end >= start + duration)).length,
  })).filter((s) => s.available > 0).sort((a, b) => b.available - a.available || a.startsAt.localeCompare(b.startsAt)).slice(0, 5)
}

export function typicalCircleTime(c: BuildCircle, viewerZone: string, now: Date) {
  const first = dateInputValue(now, c.rhythm.zone)
  const start = Array.from({ length: 8 }, (_, i) => new Date(zonedToUtc(addDaysToDate(first, i), c.rhythm.time, c.rhythm.zone)))
    .find((date) => +date >= +now && weekdayNameInZone(date, c.rhythm.zone).toLowerCase().startsWith(c.rhythm.day))
  return start ? `${weekdayNameInZone(start, viewerZone)} ${formatTimeInZone(start, viewerZone)}` : 'Typical time unavailable'
}

export function journeyProgress(journey: Journey) {
  return { completed: journey.milestones.filter((m) => m.status === 'completed').length, selected: journey.milestones.filter((m) => m.status !== 'skipped').length }
}

export function relevantTeams(state: AppState, seeker: Team, skills: readonly SkillId[], language?: string, now = new Date()) {
  return state.teams
    .filter((t) => t.id !== seeker.id && !isBlockedBetween(state, seeker.id, t.id) && canHelpOnce(t) && t.offers.some((s) => skills.includes(s)))
    .map((t) => matchTeam({ ...seeker, needs: skills, languages: language ? [language] : seeker.languages }, t, now))
    .sort((a, b) => b.score - a.score || a.team.name.localeCompare(b.team.name))
    .slice(0, 4)
}

export function sourceReview(state: AppState, source: FollowupSource): DesignReview | undefined {
  if (source.kind === 'resource') return undefined
  if (source.kind === 'feedback') {
    return state.season.reviews.find((r) => r.id === source.reviewId && r.feedback.some((p) => p.id === source.id && p.teamId === source.teamId && p.kind === 'feedback'))
  }
  return state.season.reviews.find((r) => r.id === source.id && r.teamId === source.teamId)
}

export function publicSource(state: AppState, source: FollowupSource): boolean {
  if (source.kind === 'resource') return Boolean(state.teams.find((t) => t.id === source.teamId)?.resources.some((r) => r.title === source.title))
  const review = sourceReview(state, source)
  return Boolean(review && review.visibility === 'public' && review.status !== 'draft')
}

export function canSeeSource(state: AppState, source: FollowupSource, account: string): boolean {
  if (source.kind === 'resource') return publicSource(state, source)
  const review = sourceReview(state, source)
  return Boolean(review && review.status !== 'draft' && canSeeReview(review, account))
}

export type ReviewMeetingContext = Pick<Connection, 'id' | 'fromTeamId' | 'toTeamId' | 'goal' | 'status' | 'sharedGoal'> & { href: string }
const meetingId = (review: string, peer: string) => `review-session:${review}:${peer}`

export function reviewMeetingContext(state: AppState, id: string): ReviewMeetingContext | undefined {
  const [namespace, reviewId, peerId] = id.split(':')
  if (namespace !== 'review-session' || id !== meetingId(reviewId, peerId)) return undefined
  const r = state.season.reviews.find((x) => x.id === reviewId)
  if (!r || !r.invited.some((i) => i.teamId === peerId && i.mode === 'live')) return undefined
  if (!canSeeReview(r, peerId) || isBlockedBetween(state, r.teamId, peerId)) return undefined
  return { id, fromTeamId: r.teamId, toTeamId: peerId, goal: r.title, status: reviewAcceptsFeedback(r) ? 'active' : 'closed', href: reviewHref(r.id) }
}

export function reviewMeetingContexts(state: AppState, r: DesignReview, account: string): ReviewMeetingContext[] {
  return r.invited
    .filter((i) => i.mode === 'live' && (account === r.teamId || i.teamId === account))
    .flatMap((i) => {
      const context = reviewMeetingContext(state, meetingId(r.id, i.teamId))
      return context ? [context] : []
    })
}

export function seasonHrefVisible(state: AppState, href: string, account: string): boolean {
  if (href.startsWith('/collaborate/reviews/')) return state.season.reviews.some((r) => reviewHref(r.id) === href && canSeeReview(r, account))
  if (href.startsWith('/collaborate/circles/')) return state.season.circles.some((c) => circleHref(c.id) === href && (c.members.includes(account) || c.requests.some((r) => r.teamId === account && (r.kind === 'invitation' && r.status === 'pending' || r.kind === 'application' && r.status === 'declined'))))
  return true
}

export const words = (search: string) => search.toLowerCase().trim().split(/\s+/).filter(Boolean)
export const matchesWords = (search: string, values: readonly string[]) => words(search).every((word) => values.join(' ').toLowerCase().includes(word))
