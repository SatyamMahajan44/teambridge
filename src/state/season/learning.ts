import { isValidTimeZone } from '../../lib/time'
import type { DemoState } from '../../types'
import type { Action } from '../actions'

export function learningReducer(state: DemoState, action: Action): DemoState | undefined {
  const teamId = state.activeTeamId
  switch (action.type) {
    case 'journeySave': {
      const { journey } = action
      if (state.organizerActive || journey.teamId !== teamId) return state
      const journeys = [...state.season.journeys.filter((j) => j.teamId !== teamId), journey]
      return { ...state, season: { ...state.season, journeys } }
    }
    case 'topicCreate': {
      const { topic } = action
      if (state.organizerActive || topic.teamId !== teamId || !topic.title.trim() || !topic.goal.trim() || !topic.languages.length || state.season.topics.some((t) => t.id === topic.id)) return state
      return { ...state, season: { ...state.season, topics: [{ ...topic, interest: [] }, ...state.season.topics] } }
    }
    case 'topicInterest': {
      const topic = state.season.topics.find((t) => t.id === action.id)
      if (state.organizerActive || !topic || (action.interest && (!action.interest.language.trim() || !isValidTimeZone(action.interest.timeZone)))) return state
      const interest = topic.interest.filter((i) => i.teamId !== teamId)
      if (action.interest) interest.push({ ...action.interest, teamId })
      return { ...state, season: { ...state.season, topics: state.season.topics.map((t) => t === topic ? { ...t, interest } : t) } }
    }
    default:
      return undefined
  }
}
