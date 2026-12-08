import { describe, expect, it } from 'vitest'
import { UFORCE } from '../test/fixtures/teams'
import { EMPTY_FILTERS, defaultFiltersFor } from './filters'
import { applyIntentToFilters, parseSearch } from './nlSearch'

const NOW = new Date('2026-11-11T10:00:00Z') // a Wednesday
const ctx = { team: UFORCE, now: NOW }

describe('natural-language search helper', () => {
  it('turns the example request into visible filters', () => {
    const intent = parseSearch('Find an English-speaking team that can review our Java autonomous code this weekend.', ctx)
    expect(intent.target).toBe('teams')
    expect(intent.languages).toEqual(['English'])
    expect(intent.skills).toEqual(expect.arrayContaining(['java', 'autonomous']))
    expect(intent.support).toBe('one-time')
    expect(intent.when?.label).toBe('This weekend')
    expect(intent.when?.from).toBe('2026-11-13T20:00:00.000Z') // Saturday 00:00 Dubai
    expect(intent.when?.to).toBe('2026-11-15T20:00:00.000Z') // Monday 00:00 Dubai
    expect(intent.followUp).toBeUndefined()
    expect(intent.remember).toBe(false)
    expect(intent.understood.length).toBeGreaterThanOrEqual(4)
  })

  it('uses saved defaults as context but lets the sentence win for what it mentions', () => {
    const defaults = defaultFiltersFor(UFORCE)
    const intent = parseSearch('Spanish-speaking team for vision', ctx)
    const next = applyIntentToFilters(defaults, intent)
    expect(next.languages).toEqual(['Spanish'])
    expect(next.skills).toEqual(['vision'])
    expect(next.modes).toEqual(defaults.modes)
    expect(defaults.languages).toEqual(['English', 'Arabic'])
  })

  it('asks a follow-up only when nothing useful was understood', () => {
    const vague = parseSearch('help', ctx)
    expect(vague.followUp?.options.length).toBeGreaterThan(0)
    expect(parseSearch('a team for CAD', ctx).followUp).toBeUndefined()
  })

  it('separates one-time searches from requests to remember', () => {
    expect(parseSearch('From now on show me Spanish teams', ctx).remember).toBe(true)
    expect(parseSearch('Spanish teams', ctx).remember).toBe(false)
  })

  it('routes to workshops and help requests', () => {
    const ws = parseSearch('beginner CAD workshop tomorrow', ctx)
    expect(ws.target).toBe('workshops')
    expect(ws.difficulty).toBe('beginner')
    expect(ws.when?.label).toBe('Tomorrow')
    expect(parseSearch('open help requests about wiring', ctx).target).toBe('help')
  })

  it('declines to answer rules questions instead of guessing', () => {
    const intent = parseSearch('Are we allowed to use a custom sensor mount?', ctx)
    expect(intent.unsupported).toMatch(/cannot answer rules questions/)
  })

  it('does not change the base filters when nothing was understood', () => {
    const intent = parseSearch('zzz', ctx)
    expect(applyIntentToFilters(EMPTY_FILTERS, { ...intent, text: '' })).toEqual(EMPTY_FILTERS)
  })
})
