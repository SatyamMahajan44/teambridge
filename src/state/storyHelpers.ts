import { applyFilters as applyTeamFilters } from '../lib/filters'
import type { TeamFilters } from '../lib/filters'
import type { MatchResult } from '../lib/matching'
import { applyIntentToFilters } from '../lib/nlSearch'
import type { SearchIntent } from '../lib/nlSearch'
import type { Team } from '../types'

export const applyIntentFilters = (base: TeamFilters, intent: SearchIntent): TeamFilters => applyIntentToFilters(base, intent)

export const applyFilters = (results: readonly MatchResult[], filters: TeamFilters, seeker: Team, now: Date): MatchResult[] =>
  applyTeamFilters(results, filters, { seeker, view: 'all', homeCountry: seeker.country, now })
