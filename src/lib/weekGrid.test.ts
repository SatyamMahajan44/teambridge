import { describe, expect, it } from 'vitest'
import { windowsFor } from './availability'
import { cellKey, cellsToWindows, neededRange, totalHours, windowsToCells } from './weekGrid'

const strip = (ws: { day: string; start: string; end: string }[]) => ws.map(({ day, start, end }) => ({ day, start, end }))

describe('week grid', () => {
  it('round-trips ordinary windows', () => {
    const windows = [...windowsFor(['sat'], '16:00', '18:30'), ...windowsFor(['tue'], '18:00', '20:00')]
    const back = cellsToWindows(windowsToCells(windows))
    expect(strip(back)).toEqual([{ day: 'tue', start: '18:00', end: '20:00' }, { day: 'sat', start: '16:00', end: '18:30' }])
  })

  it('turns a midnight-crossing window into cells on both days and merges it back', () => {
    const cells = windowsToCells([{ day: 'fri', start: '22:00', end: '02:00' }])
    expect(cells.has(cellKey('fri', 44))).toBe(true)
    expect(cells.has(cellKey('sat', 0))).toBe(true)
    expect(cells.has(cellKey('sat', 4))).toBe(false)
    expect(strip(cellsToWindows(cells))).toEqual([{ day: 'fri', start: '22:00', end: '02:00' }])
  })

  it('wraps Sunday night into Monday', () => {
    expect(strip(cellsToWindows(windowsToCells([{ day: 'sun', start: '23:00', end: '01:00' }])))).toEqual([{ day: 'sun', start: '23:00', end: '01:00' }])
  })

  it('merges adjacent painted cells and splits gaps', () => {
    const cells = new Set([cellKey('mon', 20), cellKey('mon', 21), cellKey('mon', 23)])
    expect(strip(cellsToWindows(cells))).toEqual([{ day: 'mon', start: '10:00', end: '11:00' }, { day: 'mon', start: '11:30', end: '12:00' }])
  })

  it('keeps a full day valid and counts hours', () => {
    const cells = new Set(Array.from({ length: 48 }, (_, i) => cellKey('sun', i)))
    expect(strip(cellsToWindows(cells))).toEqual([{ day: 'sun', start: '00:00', end: '23:59' }])
    expect(totalHours(cells)).toBe(24)
  })

  it('ignores invalid windows and widens the visible range for early or late cells', () => {
    expect(windowsToCells([{ day: 'mon', start: '10:00', end: '10:00' }]).size).toBe(0)
    expect(neededRange(new Set([cellKey('mon', 2)]), [6, 24])).toEqual([1, 24])
  })
})
