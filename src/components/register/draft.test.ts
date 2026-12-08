import { describe, expect, it } from 'vitest'
import { capacityText } from '../teams/TeamBits'
import { draftToTeam, emptyDraft } from './draft'

describe('registration preview', () => {
  it('does not print an empty place in the default summary', () => {
    const team = draftToTeam({ ...emptyDraft(), name: 'Desert Sparks' })
    expect(team.about).not.toMatch(/ in \./)
    expect(team.about).toMatch(/^New FTC team\./)
  })

  it('names the city once one is entered', () => {
    expect(draftToTeam({ ...emptyDraft(), name: 'Desert Sparks', city: 'Al Ain' }).about).toMatch(/^New FTC team in Al Ain\./)
  })

  it('describes a team with no mentoring places as not offering, not as full', () => {
    expect(capacityText({ capacity: 0, acceptingRequests: true, mentoringPaused: false, oneTimeHelp: true })).toMatch(/^Not offering ongoing mentoring/)
  })
})
