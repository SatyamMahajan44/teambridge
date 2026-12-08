import { describe, expect, it } from 'vitest'
import { STUDENT_MODE_FLAG, studentModeEnabled } from './studentMode'

describe('studentModeEnabled', () => {
  it('is off without the flag, even on a staging host', () => {
    expect(studentModeEnabled(undefined, 'teambridge-staging.vercel.app')).toBe(false)
    expect(studentModeEnabled('', 'teambridge-staging.vercel.app')).toBe(false)
    expect(studentModeEnabled('true', 'teambridge-staging.vercel.app')).toBe(false)
  })

  it('never turns on for the production site, even with the flag', () => {
    expect(studentModeEnabled(STUDENT_MODE_FLAG, 'teambridge.vercel.app')).toBe(false)
    expect(studentModeEnabled(STUDENT_MODE_FLAG, 'teambridge.org')).toBe(false)
    expect(studentModeEnabled(STUDENT_MODE_FLAG, 'notstaging.example.org')).toBe(false)
  })

  it('turns on for a staging host or a local build with the flag', () => {
    expect(studentModeEnabled(STUDENT_MODE_FLAG, 'teambridge-staging.vercel.app')).toBe(true)
    expect(studentModeEnabled(` ${STUDENT_MODE_FLAG} `, 'staging.teambridge.org')).toBe(true)
    expect(studentModeEnabled(STUDENT_MODE_FLAG, 'TeamBridge-Staging.vercel.app')).toBe(true)
    expect(studentModeEnabled(STUDENT_MODE_FLAG, 'localhost')).toBe(true)
    expect(studentModeEnabled(STUDENT_MODE_FLAG, '127.0.0.1')).toBe(true)
  })
})
