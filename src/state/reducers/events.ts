import { hasRoomFor, placesNeeded, promoteWaitlist } from '../../lib/events'
import type { CommunityEvent, DemoState, Registration } from '../../types'
import type { Action } from '../actions'
import { listFor } from '../selectors'
import { teamName, withNotification } from '../helpers'

const update = (state: DemoState, id: string, fn: (e: CommunityEvent) => CommunityEvent): DemoState => ({ ...state, events: state.events.map((e) => (e.id === id ? fn(e) : e)) })

/** Teams with a registration (going or waitlisted) or a saved bookmark: everyone whose plans an event change affects. */
function affectedTeams(state: DemoState, e: CommunityEvent): string[] {
  const registered = state.registrations.filter((r) => r.eventId === e.id && r.status !== 'cancelled').map((r) => r.teamId)
  const saved = Object.entries(state.savedEvents).filter(([, ids]) => ids.includes(e.id)).map(([team]) => team)
  return [...new Set([...registered, ...saved, ...(e.hostTeamId ? [e.hostTeamId] : [])])]
}

function notifyAll(state: DemoState, teams: readonly string[], build: (team: string) => Parameters<typeof withNotification>[1]): DemoState {
  return teams.reduce((acc, team) => withNotification(acc, build(team)), state)
}

export function eventReducer(state: DemoState, action: Action): DemoState | undefined {
  switch (action.type) {
    case 'submitEvent':
      if (state.events.some((e) => e.id === action.event.id)) return state
      if (action.event.topicRequestId && (state.organizerActive || action.event.kind !== 'hosted' || action.event.hostTeamId !== state.activeTeamId || !state.season.topics.some((t) => t.id === action.event.topicRequestId))) return state
      return { ...state, events: [...state.events, { ...action.event, status: 'pending-review', changes: [], reviewNotes: [] }] }

    case 'reviewEvent': {
      const e = state.events.find((x) => x.id === action.id)
      if (!e || (e.topicRequestId && !state.organizerActive) || (e.status !== 'pending-review' && e.status !== 'changes-requested' && action.action !== 'edit')) return state
      const status = action.action === 'approve' ? 'approved' : action.action === 'decline' ? 'declined' : action.action === 'request-changes' ? 'changes-requested' : e.status
      const actionLabel = action.action === 'request-changes' ? 'changes-requested' : action.action === 'approve' ? 'approved' : action.action === 'decline' ? 'declined' : 'edited'
      const next = update(state, e.id, (x) => ({ ...x, ...(action.edits ?? {}), status, reviewNotes: [...x.reviewNotes, { id: `rv-${x.reviewNotes.length + 1}`, at: action.at, action: actionLabel, note: action.note || undefined }] }))
      const owner = e.hostTeamId ?? e.external?.submittedByTeamId
      if (!owner || action.action === 'edit') return next
      const verb = action.action === 'approve' ? 'approved' : action.action === 'decline' ? 'declined' : 'needs changes'
      const notified = withNotification(next, { teamId: owner, kind: 'event-review', title: `Organizer review: “${e.topic}” ${verb}`, body: action.note || 'Simulated organizer review.', href: `/events/${e.id}`, at: action.at })
      const topic = state.season.topics.find((t) => t.id === e.topicRequestId)
      if (!topic || action.action !== 'approve') return notified
      return notifyAll(notified, [...new Set([topic.teamId, ...topic.interest.map((i) => i.teamId)])].filter((id) => id !== owner), (teamId) => ({
        teamId, kind: 'topic-workshop', title: `Workshop scheduled: ${e.topic}`, body: 'You expressed interest in this topic. Open the workshop to register separately.',
        href: `/events/${e.id}`, at: action.at,
      }))
    }

    case 'resubmitEvent': {
      const e = state.events.find((x) => x.id === action.id)
      if (!e || e.status !== 'changes-requested') return state
      return update(state, e.id, (x) => ({ ...x, ...action.edits, id: x.id, status: 'pending-review', reviewNotes: [...x.reviewNotes, { id: `rv-${x.reviewNotes.length + 1}`, at: action.at, action: 'edited', note: 'Resubmitted after requested changes.' }] }))
    }

    case 'rescheduleEvent': {
      const e = state.events.find((x) => x.id === action.id)
      if (!e || e.status !== 'approved' || action.startsAt === e.startsAt) return state
      const updated = update(state, e.id, (x) => ({
        ...x,
        startsAt: action.startsAt,
        timeZone: action.timeZone,
        changes: [...x.changes, { id: `ch-${x.changes.length + 1}`, at: action.at, type: 'rescheduled', previousStartsAt: x.startsAt, note: action.note || undefined }],
      }))
      return notifyAll(updated, affectedTeams(state, e).filter((t) => t !== e.hostTeamId), (team) => ({
        teamId: team,
        kind: 'event-change',
        title: `Rescheduled: ${e.topic}`,
        body: action.note || 'The host moved this event. Check the new time before you attend.',
        href: `/events/${e.id}`,
        at: action.at,
      }))
    }

    case 'cancelEvent': {
      const e = state.events.find((x) => x.id === action.id)
      if (!e || e.status === 'cancelled' || e.status === 'declined') return state
      const updated = update(state, e.id, (x) => ({ ...x, status: 'cancelled', changes: [...x.changes, { id: `ch-${x.changes.length + 1}`, at: action.at, type: 'cancelled', note: action.note || undefined }] }))
      return notifyAll(updated, affectedTeams(state, e).filter((t) => t !== e.hostTeamId), (team) => ({
        teamId: team,
        kind: 'event-cancelled',
        title: `Cancelled: ${e.topic}`,
        body: action.note || 'The host cancelled this event.',
        href: `/events/${e.id}`,
        at: action.at,
      }))
    }

    case 'registerForEvent': {
      const e = state.events.find((x) => x.id === action.eventId)
      if (!e || e.status !== 'approved' || e.kind !== 'hosted' || e.hostTeamId === action.teamId) return state
      if (new Date(e.startsAt).getTime() <= new Date(action.at).getTime()) return state
      if (state.registrations.some((r) => r.eventId === e.id && r.teamId === action.teamId && r.status !== 'cancelled')) return state
      const participants = e.capacityUnit === 'people' ? Math.min(Math.max(1, action.participants ?? 1), 50) : action.participants
      const probe: Registration = { id: action.id, eventId: e.id, teamId: action.teamId, status: 'going', participants, createdAt: action.at }
      const fits = hasRoomFor(e, state.registrations, placesNeeded(e, probe))
      const registration: Registration = { ...probe, status: fits ? 'going' : 'waitlist' }
      const next: DemoState = { ...state, registrations: [...state.registrations, registration] }
      return e.hostTeamId
        ? withNotification(next, { teamId: e.hostTeamId, kind: 'event-change', title: `${teamName(state, action.teamId)} ${fits ? 'registered for' : 'joined the waitlist for'} ${e.topic}`, body: participants ? `${participants} expected participants` : 'Registration received.', href: `/events/${e.id}`, at: action.at })
        : next
    }

    case 'cancelRegistration': {
      const e = state.events.find((x) => x.id === action.eventId)
      const reg = state.registrations.find((r) => r.eventId === action.eventId && r.teamId === action.teamId && r.status !== 'cancelled')
      if (!e || !reg) return state
      const cancelled = state.registrations.map((r) => (r.id === reg.id ? { ...r, status: 'cancelled' as const } : r))
      const { registrations, promoted } = promoteWaitlist(e, cancelled)
      let next: DemoState = { ...state, registrations }
      for (const p of promoted) next = withNotification(next, { teamId: p.teamId, kind: 'event-change', title: `You are in: ${e.topic}`, body: 'A place opened up and you moved off the waitlist.', href: `/events/${e.id}`, at: action.at })
      return next
    }

    default:
      return undefined
  }
}

export const isSavedEvent = (state: DemoState, eventId: string, team: string): boolean => listFor(state.savedEvents, team).includes(eventId)
