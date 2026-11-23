import type { DemoState } from '../../types'
import type { Action } from '../actions'
import { withNotification, teamName } from '../helpers'
import { canRequest } from '../selectors'
import { connectionReducer } from './connections'

export function helpReducer(state: DemoState, action: Action): DemoState | undefined {
  switch (action.type) {
    case 'createHelpRequest':
      return { ...state, helpRequests: [action.request, ...state.helpRequests] }

    case 'setHelpStatus':
      return {
        ...state,
        helpRequests: state.helpRequests.map((r) => (r.id === action.id ? { ...r, status: action.status, ...(action.status === 'open' ? { acceptedResponseId: undefined, resolutionSummary: undefined, solutionPublished: false } : {}) } : r)),
      }

    case 'offerHelp': {
      const request = state.helpRequests.find((r) => r.id === action.response.requestId)
      if (!request) return state
      const withReply: DemoState = { ...state, helpResponses: [...state.helpResponses, action.response] }
      let next = withNotification(withReply, { teamId: request.teamId, kind: 'help', title: `${teamName(state, action.response.teamId)} replied to your request`, body: request.title, href: `/help/${request.id}`, at: action.response.createdAt })
      const c = action.connection
      if (c && canRequest(next, c.fromTeamId, c.toTeamId, c.supportType).ok) next = connectionReducer(next, { type: 'requestConnection', connection: c }) ?? next
      return next
    }

    case 'addHelpReply': {
      const request = state.helpRequests.find((r) => r.id === action.response.requestId)
      if (!request) return state
      const next: DemoState = { ...state, helpResponses: [...state.helpResponses, action.response] }
      // Clarifying questions notify the other side of the thread.
      const target = action.response.teamId === request.teamId ? state.helpResponses.find((r) => r.requestId === request.id && r.teamId !== request.teamId)?.teamId : request.teamId
      return target ? withNotification(next, { teamId: target, kind: 'help', title: `${teamName(state, action.response.teamId)} ${action.response.kind === 'question' ? 'asked a clarifying question' : 'replied'}`, body: request.title, href: `/help/${request.id}`, at: action.response.createdAt }) : next
    }

    case 'markHelpful':
      return { ...state, helpResponses: state.helpResponses.map((r) => (r.id === action.responseId ? { ...r, helpful: !r.helpful } : r)) }

    case 'resolveHelp': {
      const summary = action.summary.trim()
      if (!summary) return state
      return {
        ...state,
        helpRequests: state.helpRequests.map((r) => (r.id === action.requestId ? { ...r, status: 'resolved', acceptedResponseId: action.responseId, resolutionSummary: summary, solutionPublished: action.publish } : r)),
        helpResponses: action.responseId ? state.helpResponses.map((r) => (r.id === action.responseId ? { ...r, helpful: true } : r)) : state.helpResponses,
      }
    }

    case 'setSolutionPublished':
      return { ...state, helpRequests: state.helpRequests.map((r) => (r.id === action.requestId && r.resolutionSummary ? { ...r, solutionPublished: action.publish } : r)) }

    default:
      return undefined
  }
}
