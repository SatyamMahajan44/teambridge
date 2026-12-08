import type { AppState } from '../types'
import type { Action } from './actions'

/**
 * Who may perform an action. The reducer consults this before any domain reducer runs, so an action
 * that names another team as its author, or a moderation action outside the moderation view, changes
 * nothing.
 *
 * The acting account is `state.activeTeamId`. This keeps the app honest; the security boundary is the
 * database's row-level security (supabase/migrations), which checks every write against the signed-in
 * person again.
 */
export function isAuthorized(state: AppState, action: Action): boolean {
  const actor = state.activeTeamId
  const is = (teamId: string | undefined): boolean => teamId === actor
  const memberOfActor = (memberId: string): boolean => state.members.some((m) => m.id === memberId && m.teamId === actor)
  const ownsHelp = (requestId: string): boolean => is(state.helpRequests.find((r) => r.id === requestId)?.teamId)
  const connection = (id: string) => state.connections.find((c) => c.id === id)
  const inConnection = (id: string): boolean => {
    const c = connection(id)
    return c !== undefined && (is(c.fromTeamId) || is(c.toTeamId))
  }
  const conversation = (id: string) => state.conversations.find((c) => c.id === id)
  const event = (id: string) => state.events.find((e) => e.id === id)

  switch (action.type) {
    // Only moderators may open the moderation view; people switch only between their own teams.
    case 'setOrganizer':
      return !action.active || Boolean(state.viewer?.isModerator)
    case 'switchAccount':
      return state.accountIds.includes(action.teamId)

    // Moderation and organizer review.
    case 'reviewReport':
    case 'reviewEvent':
      return state.organizerActive

    // Team profile, preferences and workspace.
    case 'updateTeam': {
      const current = state.teams.find((t) => t.id === action.team.id)
      return is(action.team.id) && current !== undefined && current.kind === action.team.kind
    }
    case 'savePrefs':
    case 'confirmAvailability':
    case 'completeAnnualReview':
    case 'markAllNotificationsRead':
    case 'transferOwnership':
      return is(action.teamId)
    case 'markNotificationRead':
      return is(state.notifications.find((n) => n.id === action.id)?.teamId)
    case 'inviteMember':
      return is(action.member.teamId)
    case 'changeRole':
    case 'activateMember':
    case 'removeMember':
      return memberOfActor(action.memberId)
    case 'report':
      return is(action.report.reporterTeamId)

    // Messaging.
    case 'startConversation':
      return is(action.conversation.requestedBy) && is(action.message.senderTeamId)
    case 'sendMessage':
      return is(action.message.senderTeamId) && Boolean(conversation(action.message.conversationId)?.teamIds.includes(actor))
    case 'respondConversation':
      return is(action.byTeamId)
    case 'markRead':
    case 'toggleMute':
      return is(action.teamId)
    // Connections and meetings.
    case 'requestConnection':
      return is(action.connection.fromTeamId)
    case 'acceptConnection':
    case 'declineConnection':
      return is(connection(action.id)?.toTeamId)
    case 'withdrawConnection':
      return is(connection(action.id)?.fromTeamId)
    case 'sendReminder':
    case 'respondMeeting':
    case 'counterMeeting':
    case 'cancelMeeting':
      return is(action.byTeamId)
    case 'proposeMeeting':
      return is(action.meeting.proposedByTeamId)
    case 'addNote':
      return is(action.note.authorTeamId) && inConnection(action.connectionId)
    case 'pauseConnection':
    case 'resumeConnection':
    case 'completeConnection':
    case 'requestRematch':
      return inConnection(action.id)
    case 'addTask':
      return inConnection(action.connectionId) && is(action.task.createdByTeamId)
    case 'setTaskState':
    case 'removeTask':
    case 'addCheckIn':
      return inConnection(action.connectionId)

    // Help Board.
    case 'createHelpRequest':
      return is(action.request.teamId)
    case 'setHelpStatus':
      return ownsHelp(action.id)
    case 'resolveHelp':
    case 'setSolutionPublished':
      return ownsHelp(action.requestId)
    case 'markHelpful': {
      const response = state.helpResponses.find((r) => r.id === action.responseId)
      return response !== undefined && ownsHelp(response.requestId)
    }
    case 'offerHelp':
    case 'addHelpReply':
      return is(action.response.teamId)

    // Events.
    case 'rescheduleEvent':
    case 'cancelEvent': {
      const e = event(action.id)
      return state.organizerActive || is(e?.hostTeamId) || is(e?.external?.submittedByTeamId)
    }
    case 'registerForEvent':
    case 'cancelRegistration':
      return is(action.teamId)

    default:
      // System actions (tick, reset, account switch, registration) and season actions,
      // whose reducers already check the acting team themselves.
      return true
  }
}
