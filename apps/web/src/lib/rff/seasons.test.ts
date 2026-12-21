import { describe, expect, it } from 'vitest'
import { currentSeason } from './seasons'

describe('the current season', () => {
  it('is the newest season being played', () => {
    expect(
      currentSeason([
        { year: 2024, status: 'complete' },
        { year: 2026, status: 'in-season' },
        { year: 2025, status: 'complete' },
      ])
    ).toBe(2026)
  })

  it('stays on last season while the next is set up or drafted', () => {
    expect(
      currentSeason([
        { year: 2026, status: 'complete' },
        { year: 2027, status: 'drafting' },
      ])
    ).toBe(2026)
  })

  it('is a new league’s only season, even before it starts', () => {
    expect(currentSeason([{ year: 2027, status: 'setup' }])).toBe(2027)
  })

  it('is nothing when there are no seasons', () => {
    expect(currentSeason([])).toBeUndefined()
  })
})
