import { describe, expect, it } from 'vitest'
import { createSeedState } from '../../test/fixtures/seed'
import { canSign, letterHold, normaliseCode, partsHold, placeholders, VERIFY_CODE } from './selectors'
import type { AckLetter } from './types'

describe('community selectors', () => {
  it('normalises pasted verification codes', () => {
    expect(normaliseCode(' tb-1a2b 3c4d-5e6f7a8b ')).toBe('TB-1A2B-3C4D-5E6F-7A8B')
    expect(normaliseCode('1A2B3C4D5E6F7A8B')).toBe('TB-1A2B-3C4D-5E6F-7A8B')
    expect(VERIFY_CODE.test(normaliseCode('tb-1a2b-3c4d-5e6f-7a8b'))).toBe(true)
    expect(VERIFY_CODE.test(normaliseCode('TB-123'))).toBe(false)
  })

  it('finds text the signing team still has to write', () => {
    expect(placeholders('One [[two]] three [[four, five]]')).toEqual(['[[two]]', '[[four, five]]'])
    expect(placeholders('Nothing left')).toEqual([])
  })

  it('opens the Parts Bank only to verified teams in an open country', () => {
    const state = createSeedState()
    const team = state.teams.find((t) => t.id === state.activeTeamId)!
    expect(partsHold(state, team)).toMatch(/United Arab Emirates/)
    const open = { ...state, community: { ...state.community, regions: [{ country: team.country, name: 'Here' }] } }
    expect(partsHold(open, team)).toBeUndefined()
    expect(partsHold(open, { ...team, verification: 'pending' })).toMatch(/verified/)
    expect(partsHold({ ...open, organizerActive: true }, team)).toMatch(/Switch back/)
    expect(letterHold(false, 'pending')).toMatch(/verified/)
    expect(letterHold(false, 'verified')).toBeUndefined()
  })

  it('lets only owners and coaches of the receiving team sign a waiting letter', () => {
    const state = createSeedState()
    const letter = { recipientTeamId: 'helped', status: 'requested' } as AckLetter
    const viewer = (role: 'owner' | 'coach' | 'mentor') => ({ ...state, viewer: { userId: 'u', displayName: 'U', roleKind: 'coach' as const, isModerator: false, roles: { helped: role } } })
    expect(canSign(viewer('owner'), letter)).toBe(true)
    expect(canSign(viewer('coach'), letter)).toBe(true)
    expect(canSign(viewer('mentor'), letter)).toBe(false)
    expect(canSign(viewer('owner'), { ...letter, status: 'signed' })).toBe(false)
  })
})
