import { describe, expect, it } from 'vitest'
import { teamFromRow, connectionFromRow, messageFromRow } from './rows'
import { pushOps } from './sync'

describe('untrusted database JSON', () => {
  it.each([null, 'bad', [], { windows: null }, { windows: [null], exceptions: [] }])('handles malformed schedules: %j', (schedule) => {
    const team = teamFromRow({ schedule, time_zone: 'Invalid/Zone', resources: [null, { title: {}, kind: 1 }] })
    expect(team.schedule).toEqual({ windows: [], exceptions: [] })
    expect(team.resources).toEqual([])
    expect(team.timeZone).toBe('UTC')
  })

  it('preserves valid windows, exceptions and resource fields', () => {
    const schedule = {
      windows: [{ id: 'w', day: 'sat', start: '23:00', end: '01:00' }],
      exceptions: [{ id: 'e', date: '2026-12-10', kind: 'unavailable', note: 'Away' }],
    }
    expect(teamFromRow({ schedule }).schedule).toEqual(schedule)
  })

  it('removes nulls from database text arrays before matching languages', () => {
    expect(teamFromRow({ languages: [null, 'English'], hardware: [null] }).languages).toEqual(['English'])
    expect(teamFromRow({ hardware: [null] }).hardware).toEqual([])
  })

  it('drops malformed connection items and rejects invalid requested times', () => {
    const row = connectionFromRow({ notes: [null, { text: {} }], tasks: [42], requested_time: { startsAt: 'invalid', durationMinutes: 60 }, created_at: 'invalid' })
    expect(row.notes).toEqual([])
    expect(row.tasks).toEqual([])
    expect(row.requestedTime).toBeUndefined()
    expect(row.createdAt).toBe('1970-01-01T00:00:00.000Z')
  })

  it('preserves attachment metadata while removing remote or unsafe previews', () => {
    const attachment = { id: 'a', name: 'CAD', size: 100, mime: 'image/png' }
    const message = messageFromRow({ attachments: [null, { ...attachment, previewUrl: 'https://tracker.example/image.png' }, { ...attachment, id: 'b', previewUrl: 'data:image/png;base64,YQ==' }] })
    expect(message.attachments).toEqual([{ ...attachment, previewUrl: undefined }, { ...attachment, id: 'b', previewUrl: 'data:image/png;base64,YQ==' }])
  })

  it('stops queued writes when the signed-in identity changes', async () => {
    let current = true
    const applied: string[] = []
    await pushOps({ select: async () => [], apply: async (op) => { applied.push(op.table); current = false } }, [
      { kind: 'insert', table: 'teams', row: {} }, { kind: 'insert', table: 'messages', row: {} },
    ], () => current)
    expect(applied).toEqual(['teams'])
  })
})
