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

  it.each(['setup', 'drafting'] as const)('moves to the next season in %s once the last is complete', (status) => {
    expect(
      currentSeason([
        { year: 2026, status: 'complete' },
        { year: 2027, status },
      ])
    ).toBe(2027)
  })

  it.each(['in-season', 'finals'] as const)('stays on a season in %s while the next is set up', (status) => {
    expect(
      currentSeason([
        { year: 2026, status },
        { year: 2027, status: 'setup' },
      ])
    ).toBe(2026)
  })

  it('is the last season until the next is started', () => {
    expect(
      currentSeason([
        { year: 2025, status: 'complete' },
        { year: 2026, status: 'complete' },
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
