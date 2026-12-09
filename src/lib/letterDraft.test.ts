import { describe, expect, it } from 'vitest'
import { draftLetter, IMPACT_PLACEHOLDER, letterDate, letterPeriod, paragraphs } from './letterDraft'

const base = { helper: 'UFORCE', helped: 'Desert Gears', periodStart: '2026-09-01', periodEnd: '2026-11-30' }

describe('letter drafts', () => {
  it('writes a mentorship letter in the receiving team’s voice from the connection record', () => {
    const d = draftLetter({ ...base, facts: { kind: 'connection', support: 'mentorship', topic: 'Autonomous', goal: 'Score a reliable autonomous.', sessions: 6, workedOn: ['Odometry tuning.', 'Path planning'] } })
    expect(d.kind).toBe('mentorship')
    expect(d.title).toBe('Acknowledgement of mentorship')
    const [opening, activity, impact, closing] = paragraphs(d.body)
    expect(opening).toBe('On behalf of Desert Gears, we are pleased to acknowledge the mentorship our team received from UFORCE.')
    expect(activity).toContain('between 1 September 2026 and 30 November 2026')
    expect(activity).toContain('“Score a reliable autonomous”')
    expect(activity).toContain('6 confirmed sessions')
    expect(activity).toContain('Together we worked on odometry tuning and path planning.')
    expect(impact).toBe(IMPACT_PLACEHOLDER)
    expect(closing).toContain('describes our own experience')
  })

  it('states only recorded facts for each kind of help', () => {
    expect(draftLetter({ ...base, facts: { kind: 'parts', quantity: 2, part: 'REV Core Hex Motor', condition: 'Used, working', purpose: 'our intake' } }).body).toContain('donated 2 × REV Core Hex Motor (used, working)')
    const wheels = draftLetter({ ...base, facts: { kind: 'parts', quantity: 1, part: 'Mecanum wheels (set of 4)', condition: 'Used, working', purpose: '' } }).body
    expect(wheels).toContain('1 × Mecanum wheels (set of 4), used, working to our team')
    expect(wheels).toContain('for sharing these parts with our team')
    expect(wheels).not.toContain('time and generosity')
    expect(draftLetter({ ...base, facts: { kind: 'help', question: 'Why does our robot drift?', markedHelpful: true } }).body).toContain('which we marked as helpful')
    expect(draftLetter({ ...base, facts: { kind: 'event', workshop: 'Intro to CAD', date: '2026-10-10T15:00:00Z' } }).kind).toBe('workshop')
    expect(draftLetter({ ...base, facts: { kind: 'review', review: 'Lift v2', feedbackCount: 3 } }).body).toContain('in 3 separate responses')
    const outreach = draftLetter({ ...base, facts: { kind: 'outreach' } })
    expect(outreach.kind).toBe('outreach')
    expect(outreach.body.match(/\[\[/g)).toHaveLength(2)
  })

  it('formats dates and periods in British English', () => {
    expect(letterDate('2026-12-01')).toBe('1 December 2026')
    expect(letterPeriod('2026-12-01', '2026-12-01')).toBe('on 1 December 2026')
    expect(paragraphs('a\n\n\n  b  \n\n')).toEqual(['a', 'b'])
  })
})
