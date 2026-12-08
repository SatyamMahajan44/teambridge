import type { AppState } from '../types'
import type { Action } from './actions'
import { isAuthorized } from './authz'
import { isHeld } from './verifiedOnly'
import { connectionReducer } from './reducers/connections'
import { eventReducer } from './reducers/events'
import { helpReducer } from './reducers/help'
import { messagingReducer } from './reducers/messaging'
import { workspaceReducer } from './reducers/workspace'

export type { Action } from './actions'

import { reviewReducer } from './season/reviews'
import { circleReducer } from './season/circles'
import { learningReducer } from './season/learning'

const REDUCERS = [workspaceReducer, connectionReducer, messagingReducer, helpReducer, eventReducer, reviewReducer, circleReducer, learningReducer] as const

/**
 * Every state change in the app is an Action handled here. Each domain reducer returns `undefined`
 * for actions it does not own, so the first one that recognises an action decides the result.
 * Reducers are pure: ids and timestamps arrive on the action, never from the clock.
 */
export function reducer(state: AppState, action: Action): AppState {
  if (!isAuthorized(state, action) || isHeld(state, action)) return state
  for (const handle of REDUCERS) {
    const result = handle(state, action)
    if (result !== undefined) return result
  }
  return state
}
