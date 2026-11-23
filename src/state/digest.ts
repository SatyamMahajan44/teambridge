import { currentSeasonActivity, seasonNotificationActivity } from './season/activity'
import { CATEGORY_SKILLS, DIGEST_CATEGORIES, skillLabel } from '../data/options'
import { isUpcomingEvent } from '../lib/events'
import { recommend } from '../lib/matching'
import { formatInZone, zoneOffsetLabel } from '../lib/time'
import type { DemoState, DigestCategory, Team } from '../types'
import { DAY_MS } from './helpers'
import { connectionsFor, conversationsFor, discoverableTeams, findTeam, listFor, otherTeam, partnerId, prefsFor, proposalsAwaiting, proposalsSentBy, unreadCount, upcomingConfirmedMeetings } from './selectors'

/**
 * "confirmed"      — something both sides have agreed or that is already on the record.
 * "pending"        — waiting for someone to respond.
 * "change"         — something that changed or was cancelled.
 * "recommendation" — a suggestion generated from your profile. Not a commitment.
 */
export type DigestStatus = 'confirmed' | 'pending' | 'change' | 'recommendation'

export interface DigestItem {
  readonly id: string
  readonly text: string
  readonly detail?: string
  /** Router path of the record this item comes from. */
  readonly href: string
  readonly status: DigestStatus
}

export interface DigestSection {
  readonly category: DigestCategory
  readonly title: string
  readonly items: readonly DigestItem[]
}

export interface Digest {
  readonly teamId: string
  readonly generatedAt: string
  readonly subject: string
  readonly frequency: 'daily' | 'weekly'
  readonly timeZone: string
  readonly sections: readonly DigestSection[]
  readonly itemCount: number
}

const titleOf = (category: DigestCategory): string => DIGEST_CATEGORIES.find((c) => c.id === category)?.label ?? category
const CHANGE_WINDOW_DAYS = 14

/**
 * Deterministic digest built only from records in local state. There is no AI service involved,
 * nothing is invented, and every item links to its source record.
 */
export function buildDigest(state: DemoState, account: string, now: Date, only?: readonly DigestCategory[]): Digest {
  const team = findTeam(state, account)
  const prefs = prefsFor(state, account)
  const enabled = only ?? prefs.digest.categories
  const tz = prefs.digest.timeZone || team?.timeZone || 'UTC'
  const horizonDays = prefs.digest.frequency === 'daily' ? 7 : 21
  const horizon = now.getTime() + horizonDays * DAY_MS
  const name = (id: string) => findTeam(state, id)?.name ?? 'A team'
  const conns = connectionsFor(state, account)
  const sections: Record<DigestCategory, DigestItem[]> = { requests: [], messages: [], mentorship: [], workshops: [], changes: [], saved: [], opportunities: [], 'next-actions': [] }

  for (const c of conns.incoming) sections.requests.push({ id: `r-${c.id}`, text: `${name(c.fromTeamId)} is waiting for your answer`, detail: `${skillLabel(c.topic)}: ${c.goal}`, href: '/dashboard?tab=requests', status: 'pending' })
  for (const c of conns.outgoing) sections.requests.push({ id: `o-${c.id}`, text: `Waiting for ${name(c.toTeamId)} to answer your request`, detail: skillLabel(c.topic), href: '/dashboard?tab=requests', status: 'pending' })

  for (const c of conversationsFor(state, account)) {
    const unread = unreadCount(state, c, account)
    if (c.status === 'active' && unread > 0) sections.messages.push({ id: `u-${c.id}`, text: `${unread} unread from ${name(otherTeam(c, account))}`, href: `/messages/${c.id}`, status: 'pending' })
    if (c.status === 'request' && c.requestedBy !== account) sections.messages.push({ id: `cr-${c.id}`, text: `${name(otherTeam(c, account))} asked to start a conversation`, href: `/messages/${c.id}`, status: 'pending' })
  }

  for (const m of upcomingConfirmedMeetings(state, account, now)) {
    if (new Date(m.startsAt).getTime() > horizon) continue
    const c = state.connections.find((x) => x.id === m.connectionId)
    sections.mentorship.push({ id: `m-${m.id}`, text: `Confirmed session with ${c ? name(partnerId(c, account)) : 'your partner'}`, detail: `${formatInZone(m.startsAt, tz)} (${zoneOffsetLabel(tz, new Date(m.startsAt))}). Confirmed by both teams.`, href: `/dashboard?tab=connections#${c?.id ?? ''}`, status: 'confirmed' })
  }
  for (const m of proposalsAwaiting(state, account)) sections.mentorship.push({ id: `mp-${m.id}`, text: `${name(m.proposedByTeamId)} proposed a meeting`, detail: `${formatInZone(m.startsAt, tz)}. Proposed only: not confirmed until you accept.`, href: `/dashboard?tab=connections#${m.connectionId}`, status: 'pending' })
  for (const m of proposalsSentBy(state, account)) {
    const c = state.connections.find((x) => x.id === m.connectionId)
    sections.mentorship.push({ id: `ms-${m.id}`, text: `Your proposal is waiting for ${c ? name(partnerId(c, account)) : 'the other team'}`, detail: `${formatInZone(m.startsAt, tz)}. Not confirmed yet.`, href: `/dashboard?tab=connections#${m.connectionId}`, status: 'pending' })
  }

  for (const reg of state.registrations.filter((r) => r.teamId === account && r.status !== 'cancelled')) {
    const e = state.events.find((x) => x.id === reg.eventId)
    if (!e || e.status !== 'approved' || !isUpcomingEvent(e, now) || new Date(e.startsAt).getTime() > horizon) continue
    sections.workshops.push({ id: `w-${reg.id}`, text: reg.status === 'going' ? `You are registered: ${e.topic}` : `You are on the waitlist: ${e.topic}`, detail: `${formatInZone(e.startsAt, tz)} your digest time zone`, href: `/events/${e.id}`, status: reg.status === 'going' ? 'confirmed' : 'pending' })
  }

  const since = now.getTime() - CHANGE_WINDOW_DAYS * DAY_MS
  for (const n of state.notifications.filter((x) => x.teamId === account && !x.href.startsWith('/collaborate/') && ['event-change', 'event-cancelled', 'event-review', 'meeting', 'connection'].includes(x.kind) && new Date(x.createdAt).getTime() >= since && !(x.kind === 'meeting' && /proposed a meeting/.test(x.title)))) {
    // Proposals are reported (with their live status) under mentorship, so a stale "proposed" note is not repeated here.
    sections.changes.push({ id: `c-${n.id}`, text: n.title, detail: n.body, href: n.href, status: 'change' })
  }

  for (const id of listFor(state.savedRequests, account)) {
    const r = state.helpRequests.find((x) => x.id === id)
    if (!r) continue
    const replies = state.helpResponses.filter((x) => x.requestId === r.id).length
    if (r.status === 'open' && replies === 0) continue
    sections.saved.push({ id: `s-${r.id}`, text: `Saved request “${r.title}” is ${r.status === 'in-progress' ? 'in progress' : r.status}`, detail: replies > 0 ? `${replies} ${replies === 1 ? 'reply' : 'replies'} so far` : undefined, href: `/help/${r.id}`, status: 'change' })
  }

  if (team) {
    const pool = discoverableTeams({ ...state, activeTeamId: account })
    for (const r of recommend(team, pool, 1, now).international.concat(recommend(team, pool, 1, now).nearby).slice(0, 2)) {
      sections.opportunities.push({ id: `t-${r.team.id}`, text: `Recommended team: ${r.team.name}`, detail: `${r.overlap.lines[0] ?? r.reasons[0]?.text ?? ''} Suggestion only.`.trim(), href: `/teams/${r.team.id}`, status: 'recommendation' })
    }
    for (const e of state.events) {
      if (e.status !== 'approved' || !isUpcomingEvent(e, now) || new Date(e.startsAt).getTime() > now.getTime() + 21 * DAY_MS) continue
      if (e.hostTeamId === account || state.registrations.some((r) => r.eventId === e.id && r.teamId === account && r.status !== 'cancelled')) continue
      if (e.skill && (team.needs.includes(e.skill) || team.workshopInterests.topics.includes(e.skill))) sections.opportunities.push({ id: `e-${e.id}`, text: `Workshop that matches your needs: ${e.topic}`, detail: `${formatInZone(e.startsAt, tz)}. Suggestion only: you have not registered.`, href: `/events/${e.id}`, status: 'recommendation' })
    }
    for (const r of state.helpRequests) {
      if (r.status !== 'open' || r.teamId === account || state.blocked[account]?.includes(r.teamId)) continue
      if (CATEGORY_SKILLS[r.category].some((s) => team.offers.includes(s)) && r.category !== 'rules') sections.opportunities.push({ id: `h-${r.id}`, text: `You could help with: ${r.title}`, href: `/help/${r.id}`, status: 'recommendation' })
    }
    sections.opportunities.splice(5)
  }

  for (const m of proposalsAwaiting(state, account)) sections['next-actions'].push({ id: `na-m-${m.id}`, text: 'Accept, decline or suggest another time for a proposed meeting', href: `/dashboard?tab=connections#${m.connectionId}`, status: 'pending' })
  for (const c of conns.active) {
    for (const t of c.tasks) {
      if (t.state !== 'agreed' || (t.private && t.createdByTeamId !== account)) continue
      if (t.ownerTeamId && t.ownerTeamId !== account) continue
      sections['next-actions'].push({ id: `na-t-${t.id}`, text: t.text, detail: t.due ? `Due ${t.due}. Agreed action.` : 'Agreed action', href: `/dashboard?tab=connections#${c.id}`, status: 'confirmed' })
    }
  }
  const stale = team?.availabilityConfirmedAt ? (now.getTime() - new Date(team.availabilityConfirmedAt).getTime()) / DAY_MS : undefined
  if (stale !== undefined && stale > 90) sections['next-actions'].push({ id: 'na-confirm', text: `Re-confirm your availability (last confirmed ${Math.floor(stale)} days ago)`, href: '/settings?tab=review', status: 'recommendation' })

  const activity = [...seasonNotificationActivity(state, account, since, false), ...currentSeasonActivity(state, account, now, horizon, tz)]
  for (const item of activity) {
    if (sections[item.group].some((x) => x.href === item.href && (item.group === 'workshops' || item.group === 'changes'))) continue
    sections[item.group].push({ id: `season-${item.id}`, text: item.title, detail: item.detail, href: item.href, status: item.status })
  }
  const built = (Object.keys(sections) as DigestCategory[])
    .filter((c) => enabled.includes(c))
    .map((category) => ({ category, title: titleOf(category), items: sections[category] }))
  const itemCount = built.reduce((n, s) => n + s.items.length, 0)
  return {
    teamId: account,
    generatedAt: now.toISOString(),
    subject: `TeamBridge ${prefs.digest.frequency} digest for ${team?.name ?? 'your team'}: ${itemCount} ${itemCount === 1 ? 'item' : 'items'}`,
    frequency: prefs.digest.frequency,
    timeZone: tz,
    sections: built,
    itemCount,
  }
}

export const digestTeamName = (team: Team | undefined): string => team?.name ?? 'your team'
