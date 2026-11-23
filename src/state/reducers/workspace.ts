import type { DemoState, PerAccount, TeamMember } from '../../types'
import type { Action } from '../actions'
import { closeRequestConversation, updateConversation } from '../helpers'
import { conversationId } from '../selectors'

const toggleIn = (map: PerAccount, account: string, value: string): PerAccount => {
  const current = map[account] ?? []
  return { ...map, [account]: current.includes(value) ? current.filter((v) => v !== value) : [...current, value] }
}

const setMember = (state: DemoState, id: string, fn: (m: TeamMember) => TeamMember): DemoState => ({ ...state, members: state.members.map((m) => (m.id === id ? fn(m) : m)) })

/** Block: withdraw pending requests between the teams and freeze their conversation. Unblock restores it. */
function applyBlock(state: DemoState, me: string, other: string, at: string): DemoState {
  const nowBlocked = (state.blocked[me] ?? []).includes(other)
  const convoId = conversationId(me, other)
  let next = state
  if (nowBlocked) {
    next = {
      ...next,
      connections: next.connections.map((c) =>
        c.status === 'pending' && ((c.fromTeamId === me && c.toTeamId === other) || (c.fromTeamId === other && c.toTeamId === me))
          ? { ...c, status: 'withdrawn', closedNote: 'Withdrawn after block.', history: [...c.history, { id: `h-${c.history.length + 1}`, at, status: 'withdrawn', byTeamId: me, note: 'Withdrawn after block.' }] }
          : c,
      ),
    }
    next = closeRequestConversation(next, me, other)
    next = updateConversation(next, convoId, (c) => (c.status === 'blocked' ? c : { ...c, status: 'blocked', statusBeforeBlock: c.status }))
  } else {
    const stillBlocked = (next.blocked[other] ?? []).includes(me)
    if (!stillBlocked) next = updateConversation(next, convoId, (c) => (c.status === 'blocked' ? { ...c, status: c.statusBeforeBlock ?? 'declined', statusBeforeBlock: undefined } : c))
  }
  return next
}

export function workspaceReducer(state: DemoState, action: Action): DemoState | undefined {
  switch (action.type) {
    case 'reset':
      return action.state
    case 'switchAccount':
      return (state.accountIds.includes(action.teamId) || state.teams.some((team) => team.id === action.teamId && team.kind === 'demo')) ? { ...state, activeTeamId: action.teamId, organizerActive: false } : state
    case 'setOrganizer':
      return { ...state, organizerActive: action.active }
    case 'registerTeam':
      return {
        ...state,
        teams: [...state.teams, action.team],
        members: [...state.members, action.owner],
        accountIds: [...state.accountIds, action.team.id],
        activeTeamId: action.team.id,
        organizerActive: false,
      }
    case 'updateTeam':
      return { ...state, teams: state.teams.map((t) => (t.id === action.team.id ? action.team : t)) }
    case 'confirmAvailability':
      return { ...state, teams: state.teams.map((t) => (t.id === action.teamId ? { ...t, availabilityConfirmedAt: action.at, capacityUpdatedAt: action.at } : t)) }
    case 'savePrefs':
      return { ...state, prefs: { ...state.prefs, [action.teamId]: action.prefs } }
    case 'toggleSavedTeam':
      return { ...state, savedTeams: toggleIn(state.savedTeams, state.activeTeamId, action.teamId) }
    case 'toggleSavedRequest':
      return { ...state, savedRequests: toggleIn(state.savedRequests, state.activeTeamId, action.requestId) }
    case 'toggleSavedEvent':
      return { ...state, savedEvents: toggleIn(state.savedEvents, state.activeTeamId, action.eventId) }
    case 'toggleBlock':
      return applyBlock({ ...state, blocked: toggleIn(state.blocked, state.activeTeamId, action.teamId) }, state.activeTeamId, action.teamId, action.at)
    case 'report':
      return { ...state, reports: [...state.reports, { ...action.report, status: 'open' }] }
    case 'reviewReport':
      return { ...state, reports: state.reports.map((r) => (r.id === action.id ? { ...r, status: action.status, reviewNote: action.note } : r)) }

    case 'inviteMember': {
      const m = action.member
      if (m.role === 'owner' || !m.displayName.trim() || state.members.some((x) => x.teamId === m.teamId && x.displayName.toLowerCase() === m.displayName.trim().toLowerCase())) return state
      return { ...state, members: [...state.members, { ...m, displayName: m.displayName.trim(), status: 'invited' }] }
    }
    case 'changeRole':
      return setMember(state, action.memberId, (m) => (m.role === 'owner' ? m : { ...m, role: action.role }))
    case 'activateMember':
      return setMember(state, action.memberId, (m) => (m.status === 'invited' ? { ...m, status: 'active' } : m))
    case 'removeMember':
      return { ...state, members: state.members.filter((m) => !(m.id === action.memberId && m.role !== 'owner')) }
    case 'transferOwnership': {
      const target = state.members.find((m) => m.id === action.toMemberId && m.teamId === action.teamId && m.status === 'active')
      const current = state.members.find((m) => m.teamId === action.teamId && m.role === 'owner')
      if (!target || !current || target.id === current.id) return state
      return { ...state, members: state.members.map((m) => (m.id === target.id ? { ...m, role: 'owner' as const } : m.id === current.id ? { ...m, role: 'coach' as const } : m)) }
    }
    case 'completeAnnualReview':
      return { ...state, teams: state.teams.map((t) => (t.id === action.teamId ? { ...t, availabilityConfirmedAt: action.at, capacityUpdatedAt: action.at, lastActiveAt: action.at } : t)) }

    case 'markNotificationRead':
      return { ...state, notifications: state.notifications.map((n) => (n.id === action.id && !n.readAt ? { ...n, readAt: action.at } : n)) }
    case 'markAllNotificationsRead':
      return { ...state, notifications: state.notifications.map((n) => (n.teamId === action.teamId && !n.readAt ? { ...n, readAt: action.at } : n)) }
    case 'recordDigestDelivery':
      return { ...state, digestLog: [action.delivery, ...state.digestLog].slice(0, 20) }
    default:
      return undefined
  }
}
