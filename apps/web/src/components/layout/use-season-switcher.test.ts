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

  it('steps to the season either side of the one shown', () => {
    expect(seasonSwitcherView(seasons, 2026, 2026).steps).toEqual({
      back: { year: 2025, label: '2025', hint: 'Previous season: 2025' },
      forward: { year: 2027, label: '2027', hint: 'Next season: 2027' },
    })
  })

  it('has no step past the oldest or the newest season', () => {
    expect(seasonSwitcherView(seasons, 2025, 2026).steps).toMatchObject({
      back: { label: '', hint: 'Previous season' },
      forward: { year: 2026 },
    })
    expect(seasonSwitcherView(seasons, 2027, 2026).steps).toMatchObject({
      back: { year: 2026 },
      forward: { label: '', hint: 'Next season' },
    })
  })

  it('steps over years the league missed, whatever order the seasons come in', () => {
    const gappy = [2026, 2020, 2023, 2019].map((year) => ({ year, status: 'complete' as const }))
    expect(seasonSwitcherView(gappy, 2023, 2026).steps).toMatchObject({
      back: { year: 2020 },
      forward: { year: 2026 },
    })
  })

  it('has no steps with only one season', () => {
    expect(seasonSwitcherView([seasons[1]], 2026, 2026).steps).toBeNull()
  })

  it('shows a plain heading until the seasons arrive', () => {
    expect(seasonSwitcherView([], undefined, undefined)).toMatchObject({
      title: 'Season',
      options: [],
      steps: null,
      away: null,
    })
  })
})
