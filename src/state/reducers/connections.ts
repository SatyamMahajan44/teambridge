import { reviewMeetingContext } from '../season/selectors'
import type { Connection, DemoState, Meeting } from '../../types'
import type { Action } from '../actions'
import { DAY_MS, REMINDER_COOLDOWN_DAYS, REQUEST_LIFETIME_DAYS, closeRequestConversation, ensureConversation, setStatus, systemMessage, teamName, updateConnection, updateConversation, withNotification } from '../helpers'
import { canRequest, conversationId } from '../selectors'

const connectionHref = (id: string) => `/dashboard?tab=requests#${id}`

function markHelpInProgress(state: DemoState, requestId: string | undefined): DemoState {
  if (!requestId) return state
  return { ...state, helpRequests: state.helpRequests.map((r) => (r.id === requestId && r.status === 'open' ? { ...r, status: 'in-progress' } : r)) }
}

const isParticipant = (c: Pick<Connection, 'fromTeamId' | 'toTeamId'>, teamId: string) => c.fromTeamId === teamId || c.toTeamId === teamId

function meetingContext(state: DemoState, id: string) {
  const c = state.connections.find((c) => c.id === id)
  return c ? { ...c, href: `/dashboard?tab=connections#${c.id}` } : reviewMeetingContext(state, id)
}

function addMeeting(state: DemoState, meeting: Meeting): DemoState {
  const connection = meetingContext(state, meeting.connectionId)
  if (!connection || !['active', 'paused'].includes(connection.status) || !isParticipant(connection, meeting.proposedByTeamId)) return state
  if (connection.id.startsWith('review-session:') && (state.organizerActive || meeting.proposedByTeamId !== state.activeTeamId)) return state
  if (!(Date.parse(meeting.startsAt) > Date.parse(meeting.createdAt)) || state.meetings.some((m) => m.id === meeting.id)) return state
  if (meeting.replaces && !state.meetings.some((m) => m.id === meeting.replaces && m.connectionId === meeting.connectionId && m.status === 'confirmed')) return state
  const other = connection.fromTeamId === meeting.proposedByTeamId ? connection.toTeamId : connection.fromTeamId
  const next = { ...state, meetings: [...state.meetings, { ...meeting, status: 'proposed' as const }] }
  return withNotification(next, {
    teamId: other,
    kind: 'meeting',
    title: `${teamName(state, meeting.proposedByTeamId)} proposed a meeting`,
    body: 'This is a proposal. Open the session to respond.',
    href: connection.href,
    at: meeting.createdAt,
  })
}

/** Expires pending requests nobody answered within their lifetime. */
function expirePending(state: DemoState, now: string): DemoState {
  let next = state
  for (const c of state.connections) {
    if (c.status !== 'pending' || !c.expiresAt || c.expiresAt > now) continue
    next = updateConnection(next, c.id, (x) => setStatus(x, 'expired', now, undefined, 'No response before the request expired.'))
    next = closeRequestConversation(next, c.fromTeamId, c.toTeamId)
    next = withNotification(next, {
      teamId: c.fromTeamId,
      kind: 'connection',
      title: `Your request to ${teamName(state, c.toTeamId)} expired`,
      body: 'Nobody answered in time. Find another team for the same topic.',
      href: `/teams?need=${c.topic}`,
      at: now,
    })
  }
  return next
}

export function connectionReducer(state: DemoState, action: Action): DemoState | undefined {
  switch (action.type) {
    case 'tick':
      return expirePending(state, action.now)

    case 'requestConnection': {
      const c = action.connection
      if (!canRequest(state, c.fromTeamId, c.toTeamId, c.supportType).ok) return state
      const created: Connection = {
        ...c,
        status: 'pending',
        expiresAt: c.expiresAt ?? new Date(new Date(c.createdAt).getTime() + REQUEST_LIFETIME_DAYS * DAY_MS).toISOString(),
        history: c.history.length ? c.history : [{ id: 'h-1', at: c.createdAt, status: 'pending', byTeamId: c.fromTeamId }],
      }
      let next: DemoState = { ...state, connections: [created, ...state.connections] }
      next = ensureConversation(next, c.fromTeamId, c.toTeamId, 'request', c.fromTeamId, c.createdAt, c.id)
      const convoId = conversationId(c.fromTeamId, c.toTeamId)
      next = {
        ...next,
        messages: [...next.messages, { id: `m-${c.id}-intro`, conversationId: convoId, senderTeamId: c.fromTeamId, body: c.intro, createdAt: c.createdAt, kind: 'text' }],
      }
      return withNotification(next, {
        teamId: c.toTeamId,
        kind: 'request',
        title: `${teamName(state, c.fromTeamId)} sent a connection request`,
        body: c.goal,
        href: connectionHref(c.id),
        at: c.createdAt,
      })
    }

    case 'declineConnection': {
      const c = state.connections.find((x) => x.id === action.id)
      if (!c || c.status !== 'pending') return state
      let next = updateConnection(state, c.id, (x) => setStatus(x, 'declined', action.at, c.toTeamId))
      next = closeRequestConversation(next, c.fromTeamId, c.toTeamId)
      return withNotification(next, { teamId: c.fromTeamId, kind: 'connection', title: `${teamName(state, c.toTeamId)} is not available right now`, body: 'They declined your request. You can look for another team.', href: `/teams?need=${c.topic}`, at: action.at })
    }

    case 'withdrawConnection': {
      const c = state.connections.find((x) => x.id === action.id)
      if (!c || c.status !== 'pending') return state
      const next = updateConnection(state, c.id, (x) => setStatus(x, 'withdrawn', action.at, c.fromTeamId))
      return closeRequestConversation(next, c.fromTeamId, c.toTeamId)
    }

    case 'acceptConnection': {
      const c = state.connections.find((x) => x.id === action.id)
      if (!c || c.status !== 'pending') return state
      let next = updateConnection(state, c.id, (x) => ({ ...setStatus(x, 'active', action.at, c.toTeamId), sharedGoal: action.sharedGoal, nextStep: action.nextStep, expiresAt: undefined }))
      next = ensureConversation(next, c.fromTeamId, c.toTeamId, 'active', c.fromTeamId, action.at, c.id)
      const convoId = conversationId(c.fromTeamId, c.toTeamId)
      next = updateConversation(next, convoId, (x) => ({ ...x, status: 'active', connectionId: c.id }))
      next = systemMessage(next, convoId, `${teamName(state, c.toTeamId)} accepted the connection. Shared goal: ${action.sharedGoal}`, action.at)
      next = markHelpInProgress(next, c.helpRequestId)
      // Saying yes to the requested time confirms it straight away: the requester proposed it, the receiver agreed.
      const confirmed = Boolean(action.confirmRequestedTime && c.requestedTime && new Date(c.requestedTime.startsAt).getTime() > new Date(action.at).getTime())
      if (confirmed && c.requestedTime) {
        const meeting: Meeting = { id: `mtg-${c.id}-requested`, connectionId: c.id, proposedByTeamId: c.fromTeamId, startsAt: c.requestedTime.startsAt, durationMinutes: c.requestedTime.durationMinutes, status: 'confirmed', createdAt: c.createdAt, respondedAt: action.at }
        next = { ...next, meetings: [...next.meetings, meeting] }
      } else if (action.meeting) next = addMeeting(next, action.meeting)
      return withNotification(next, { teamId: c.fromTeamId, kind: 'connection', title: `${teamName(state, c.toTeamId)} accepted your request`, body: confirmed ? 'They can do the time you asked for: the meeting is confirmed.' : action.meeting ? 'You are connected. They suggested another time, which is not confirmed until you accept.' : 'You are connected. Messages and meeting proposals are now open.', href: `/messages/${convoId}`, at: action.at })
    }

    case 'sendReminder': {
      const c = state.connections.find((x) => x.id === action.id)
      if (!c || c.status !== 'pending' || c.fromTeamId !== action.byTeamId) return state
      const last = c.reminders[c.reminders.length - 1]
      if (last && new Date(action.at).getTime() - new Date(last.at).getTime() < REMINDER_COOLDOWN_DAYS * DAY_MS) return state
      let next = updateConnection(state, c.id, (x) => ({ ...x, reminders: [...x.reminders, { id: `r-${x.reminders.length + 1}`, at: action.at, byTeamId: action.byTeamId }] }))
      next = systemMessage(next, conversationId(c.fromTeamId, c.toTeamId), `${teamName(state, c.fromTeamId)} sent a gentle reminder about this request.`, action.at)
      return withNotification(next, { teamId: c.toTeamId, kind: 'request', title: `Reminder from ${teamName(state, c.fromTeamId)}`, body: c.goal, href: connectionHref(c.id), at: action.at })
    }

    case 'pauseConnection':
      return updateConnection(state, action.id, (c) => (c.status === 'active' ? setStatus(c, 'paused', action.at, undefined, 'Mentoring paused.') : c))
    case 'resumeConnection':
      return updateConnection(state, action.id, (c) => (c.status === 'paused' ? setStatus(c, 'active', action.at, undefined, 'Mentoring resumed.') : c))

    case 'addNote':
      return updateConnection(state, action.connectionId, (c) => ({ ...c, notes: [...c.notes, action.note] }))

    case 'addCheckIn': {
      let next = updateConnection(state, action.connectionId, (c) => {
        const closing = action.checkIn.decision === 'close'
        const updated = { ...c, checkIns: [...c.checkIns, action.checkIn], nextStep: action.checkIn.nextStep || c.nextStep }
        return closing ? { ...setStatus(updated, 'completed', action.checkIn.createdAt, action.checkIn.byTeamId, 'Closed after check-in.'), closedNote: 'Closed after check-in.' } : updated
      })
      if (action.meeting) next = addMeeting(next, action.meeting)
      return next
    }

    case 'completeConnection':
      return updateConnection(state, action.id, (c) => ({ ...setStatus(c, 'completed', action.at, undefined, action.note), closedNote: action.note }))
    case 'requestRematch':
      return updateConnection(state, action.id, (c) => ({ ...setStatus(c, 'closed', action.at, undefined, action.note), closedNote: action.note }))

    case 'addTask':
      return updateConnection(state, action.connectionId, (c) => ({ ...c, tasks: [...c.tasks, action.task] }))
    case 'setTaskState':
      return updateConnection(state, action.connectionId, (c) => ({ ...c, tasks: c.tasks.map((t) => (t.id === action.taskId ? { ...t, state: action.state } : t)) }))
    case 'removeTask':
      return updateConnection(state, action.connectionId, (c) => ({ ...c, tasks: c.tasks.filter((t) => t.id !== action.taskId) }))

    case 'proposeMeeting':
      return addMeeting(state, action.meeting)

    case 'respondMeeting': {
      const m = state.meetings.find((x) => x.id === action.id)
      const c = m && meetingContext(state, m.connectionId)
      if (!m || !c || m.status !== 'proposed' || m.proposedByTeamId === action.byTeamId || !isParticipant(c, action.byTeamId)) return state
      if (m.connectionId.startsWith('review-session:') && (state.organizerActive || state.activeTeamId !== action.byTeamId || c.status !== 'active' || m.startsAt <= action.at)) return state
      const accepted = action.response === 'accept'
      if (accepted && m.replaces && !state.meetings.some((x) => x.id === m.replaces && x.connectionId === m.connectionId && x.status === 'confirmed')) return state
      const meetings = state.meetings.map((x) => {
        if (x.id === m.id) return { ...x, status: accepted ? ('confirmed' as const) : ('declined' as const), respondedAt: action.at }
        if (accepted && x.id === m.replaces) return { ...x, status: 'superseded' as const, supersededBy: m.id }
        return x
      })
      return withNotification({ ...state, meetings }, {
        teamId: m.proposedByTeamId,
        kind: 'meeting',
        title: accepted ? `${teamName(state, action.byTeamId)} confirmed the meeting` : `${teamName(state, action.byTeamId)} declined the meeting`,
        body: accepted ? 'It is now confirmed and appears on both dashboards.' : 'You can propose another time.',
        href: c.href,
        at: action.at,
      })
    }

    case 'counterMeeting': {
      const m = state.meetings.find((x) => x.id === action.id)
      const c = m && meetingContext(state, m.connectionId)
      if (!m || !c || m.status !== 'proposed' || m.proposedByTeamId === action.byTeamId) return state
      const next = addMeeting(state, { ...action.meeting, connectionId: m.connectionId, proposedByTeamId: action.byTeamId, replaces: m.replaces })
      if (next === state) return state
      return { ...next, meetings: next.meetings.map((x) => x.id === m.id ? { ...x, status: 'superseded' as const, supersededBy: action.meeting.id, respondedAt: action.at } : x) }
    }

    case 'cancelMeeting': {
      const m = state.meetings.find((x) => x.id === action.id)
      const c = m && meetingContext(state, m.connectionId)
      if (!m || !c || !['proposed', 'confirmed'].includes(m.status) || !isParticipant(c, action.byTeamId)) return state
      if (m.connectionId.startsWith('review-session:') && (state.organizerActive || state.activeTeamId !== action.byTeamId)) return state
      const other = c.fromTeamId === action.byTeamId ? c.toTeamId : c.fromTeamId
      return withNotification({ ...state, meetings: state.meetings.map((x) => (x.id === m.id ? { ...x, status: 'cancelled' as const, respondedAt: action.at } : x)) }, {
        teamId: other,
        kind: 'meeting',
        title: `${teamName(state, action.byTeamId)} cancelled a meeting`,
        body: 'Open the session to propose a new time.',
        href: c.href,
        at: action.at,
      })
    }

    default:
      return undefined
  }
}
