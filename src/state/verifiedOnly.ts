import type { AppState } from '../types'
import type { Action } from './actions'
import { postingHold } from './selectors'

/**
 * Actions the database only accepts from a verified team (private.acts_for and is_verified in the
 * migrations). Accepting one locally would tell the person it was posted, then lose it.
 */
const VERIFIED_ONLY: ReadonlySet<Action['type']> = new Set<Action['type']>([
  'createHelpRequest', 'offerHelp', 'addHelpReply',
  'submitEvent', 'resubmitEvent', 'rescheduleEvent', 'cancelEvent', 'registerForEvent',
  'topicCreate', 'reviewOffer', 'reviewPost',
  'circleCreate', 'circleApply', 'circleInvite', 'circleDecide', 'circlePost', 'circleEntry', 'circleSlot', 'circleVote', 'circleMeeting',
])

export function isHeld(state: AppState, action: Action): boolean {
  const needsVerification = VERIFIED_ONLY.has(action.type) || (action.type === 'topicInterest' && action.interest !== null)
  return needsVerification && postingHold(state) !== undefined
}
