import { describe, expect, it } from 'vitest'
import { seasonSwitcherView } from './use-season-switcher'

const seasons = [
  { year: 2025, status: 'complete' as const },
  { year: 2026, status: 'in-season' as const },
  { year: 2027, status: 'drafting' as const },
]

describe('the season switcher', () => {
  it('lists the newest season first and marks the current one', () => {
    const view = seasonSwitcherView(seasons, 2026, 2026)
    expect(view.options.map((o) => [o.label, o.note, o.selected])).toEqual([
      ['2027', 'Drafting', false],
      ['2026', 'Current', true],
      ['2025', 'Complete', false],
    ])
    expect(view.title).toBe('Season 2026')
    expect(view.subtitle).toBe('Current season')
    expect(view.away).toBeNull()
  })

  it('says when the app shows another season, with a way back', () => {
    const view = seasonSwitcherView(seasons, 2025, 2026)
    expect(view.subtitle).toBe('Complete')
    expect(view.away).toEqual({
      message: "You're looking at 2025 (complete).",
      backLabel: 'Back to 2026',
    })
  })

  it('shows a plain heading until the seasons arrive', () => {
    expect(seasonSwitcherView([], undefined, undefined)).toMatchObject({
      title: 'Season',
      options: [],
      away: null,
    })
  })
})
