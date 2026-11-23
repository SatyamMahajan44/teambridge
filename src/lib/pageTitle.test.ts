import { describe, expect, it } from 'vitest'
import { titleFor } from './pageTitle'

describe('page titles', () => {
  it('gives every main route its own title', () => {
    expect(titleFor('/')).toBe('Find FTC teams to learn with · TeamBridge')
    expect(titleFor('/teams')).toBe('Discover teams · TeamBridge')
    expect(titleFor('/teams/uforce')).toBe('Team profile · TeamBridge')
    expect(titleFor('/messages/abc')).toBe('Messages · TeamBridge')
    expect(titleFor('/collaborate/circles/new')).toBe('Build Circles · TeamBridge')
    expect(titleFor('/help')).toBe('Help Board · TeamBridge')
    expect(titleFor('/help/hr-1')).toBe('Help request · TeamBridge')
  })

  it('titles the policy and safety pages', () => {
    expect(titleFor('/privacy')).toBe('Privacy Policy · TeamBridge')
    expect(titleFor('/code-of-conduct')).toBe('Code of Conduct · TeamBridge')
    expect(titleFor('/safety')).toBe('Safety & reporting · TeamBridge')
    expect(titleFor('/signin')).toBe('Sign in · TeamBridge')
  })

  it('uses the not-found title for unknown routes', () => {
    expect(titleFor('/nope')).toBe('Page not found · TeamBridge')
  })
})
