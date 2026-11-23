import { formatInZone } from '../../lib/time'
import type { DemoState } from '../../types'
import type { AttentionItem } from '../attention'
import { findTeam, meetingsOf } from '../selectors'
import { circleHref, journeyHref, reviewMeetingContexts, seasonHrefVisible } from './selectors'

export interface SeasonActivity {
  id: string
  title: string
  detail: string
  href: string
  action: string
  group: 'requests' | 'mentorship' | 'workshops' | 'changes' | 'next-actions'
  status: 'pending' | 'confirmed' | 'change'
}

export function currentSeasonActivity(state: DemoState, account: string, now: Date, horizon: number, zone = findTeam(state, account)?.timeZone ?? 'UTC'): SeasonActivity[] {
  const out: SeasonActivity[] = []
  if (state.organizerActive && state.activeTeamId === account) return out
  for (const r of state.season.reviews) {
    for (const c of reviewMeetingContexts(state, r, account)) {
      for (const m of meetingsOf(state, c.id)) {
        if (Date.parse(m.startsAt) <= +now || Date.parse(m.startsAt) > horizon) continue
        const pending = m.status === 'proposed' && m.proposedByTeamId !== account && c.status === 'active'
        if (pending || m.status === 'confirmed') out.push({
          id: m.id, title: pending ? 'Respond to a live design review time' : 'Live design review confirmed',
          detail: `${r.title} · ${formatInZone(m.startsAt, zone)}`, href: c.href, action: pending ? 'Respond' : 'Open review',
          group: 'mentorship', status: pending ? 'pending' : 'confirmed',
        })
      }
    }
  }
  for (const c of state.season.circles) {
    if (c.archived) continue
    const href = circleHref(c.id)
    const applications = c.requests.filter((r) => r.kind === 'application' && r.status === 'pending').length
    if (c.facilitator === account && applications) out.push({
      id: `applications-${c.id}`, title: `${applications} pending circle ${applications === 1 ? 'application' : 'applications'}`, detail: c.name,
      href, action: 'Review applications', group: 'requests', status: 'pending',
    })
    if (c.requests.some((r) => r.teamId === account && r.kind === 'invitation' && r.status === 'pending')) out.push({
      id: `invite-${c.id}`, title: 'You have a Build Circle invitation', detail: c.name, href, action: 'Respond', group: 'requests', status: 'pending',
    })
    if (!c.members.includes(account)) continue
    for (const s of c.slots) {
      if (Date.parse(s.startsAt) <= +now || Date.parse(s.startsAt) > horizon) continue
      if (s.status === 'confirmed') out.push({
        id: s.id, title: `Upcoming circle meeting · ${c.name}`,
        detail: `${formatInZone(s.startsAt, zone)} · ${s.responses[account] === 'yes' ? 'You can attend' : s.responses[account] === 'no' ? 'You indicated unavailable' : 'Your attendance is unconfirmed'}`,
        href, action: 'Open circle', group: 'mentorship', status: 'confirmed',
      })
    }
    const actions = c.entries.filter((e) => e.kind === 'action' && !e.done && (e.ownerId ?? e.teamId) === account)
    if (actions.length) out.push({
      id: `actions-${c.id}`, title: `${actions.length} open circle ${actions.length === 1 ? 'action' : 'actions'}`, detail: actions.map((e) => e.body).join(' · '),
      href, action: 'See actions', group: 'next-actions', status: 'pending',
    })
  }
  const topics = new Set(state.season.topics.filter((t) => t.teamId === account || t.interest.some((i) => i.teamId === account)).map((t) => t.id))
  for (const event of state.events) {
    if (!event.topicRequestId || !topics.has(event.topicRequestId) || event.status !== 'approved' || event.hostTeamId === account || Date.parse(event.startsAt) <= +now || Date.parse(event.startsAt) > horizon) continue
    out.push({
      id: `topic-event-${event.id}`, title: `Workshop matching a requested topic · ${event.topic}`,
      detail: `${formatInZone(event.startsAt, zone)}. View the event to review registration.`,
      href: `/events/${event.id}`, action: 'Open workshop', group: 'workshops', status: 'change',
    })
  }
  const journey = state.season.journeys.find((j) => j.teamId === account)
  for (const m of journey?.milestones ?? []) {
    if (m.status === 'blocked' || m.id === journey?.focus && m.status === 'in-progress') out.push({
      id: `goal-${m.id}`, title: m.status === 'blocked' ? `Blocked milestone · ${m.title}` : `Current milestone · ${m.title}`, detail: m.notes || journey?.blocker || 'Open your journey to choose a next action.',
      href: journeyHref(m.id), action: 'Open milestone', group: 'next-actions', status: m.status === 'blocked' ? 'pending' : 'change',
    })
    if (m.status === 'completed' && m.updatedAt && Date.parse(m.updatedAt) >= +now - 14 * 86_400_000) out.push({
      id: `completed-${m.id}`, title: `Milestone completed · ${m.title}`, detail: m.notes || 'Recorded on your team’s checklist.',
      href: journeyHref(m.id), action: 'Open milestone', group: 'changes', status: 'change',
    })
  }
  return out
}

export function seasonNotificationActivity(state: DemoState, account: string, since: number, unreadOnly: boolean): SeasonActivity[] {
  const bySource = new Map<string, SeasonActivity>()
  if (state.organizerActive && state.activeTeamId === account) return []
  for (const n of [...state.notifications].reverse()) {
    if (n.teamId !== account || (unreadOnly && n.readAt) || Date.parse(n.createdAt) < since || !seasonHrefVisible(state, n.href, account)) continue
    const workshop = n.kind === 'topic-workshop'
    const reviewMeetingChange = n.kind === 'meeting' && n.href.startsWith('/collaborate/reviews/') && !n.title.includes('proposed a meeting')
    if (!workshop && n.kind !== 'review' && n.kind !== 'circle' && !reviewMeetingChange) continue
    if (workshop && !state.events.some((e) => e.status === 'approved' && n.href === `/events/${e.id}`)) continue
    const key = n.href
    if (bySource.has(key)) continue
    bySource.set(key, { id: n.id, title: n.title, detail: n.body, href: n.href, action: workshop ? 'See workshop' : 'Open', group: workshop ? 'workshops' : 'changes', status: unreadOnly && (n.title.includes('requested your design review') || n.title.includes('clarifying question')) ? 'pending' : 'change' })
  }
  return [...bySource.values()]
}

export function seasonAttention(state: DemoState, teamId: string, now: Date): AttentionItem[] {
  const live = currentSeasonActivity(state, teamId, now, +now + 21 * 86_400_000).filter((item) => !item.id.startsWith('actions-') && !item.id.startsWith('completed-') && !item.id.startsWith('topic-event-') && !(item.id.startsWith('goal-') && item.status === 'change'))
  const alerts = seasonNotificationActivity(state, teamId, 0, true)
  const unique = new Map<string, SeasonActivity>()
  for (const item of [...live, ...alerts]) if (!unique.has(item.href)) unique.set(item.href, item)
  return [...unique.values()].map((item) => ({
    id: `season-${item.id}`, kind: 'season', title: item.title, detail: item.detail, href: item.href, action: item.action, needsAction: item.status === 'pending',
  }))
}
