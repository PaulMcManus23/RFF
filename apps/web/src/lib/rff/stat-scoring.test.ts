import { describe, expect, it } from 'vitest'
import { demoSeason, demoStatsSeason } from '@/test-fixtures/demo-season'
import { createSeason, saveScores, saveSettings } from './season-commands'
import { countedStats, scoringRuleText, STANDARD_STAT_POINTS, statPointsFor } from './stat-scoring'
import type { Season, Slot } from './types'

// Slots in the standard order: 0-2 forwards, 3-5 mids, 6 tackler, 7 ruck, 8-11 emergencies.
const open = (season: Season) => season.rounds.find((r) => r.round === 21)!
/** In the demo's open round: the match with stats in, and one with nothing yet (neither is Alex's). */
const scored = open(demoStatsSeason()).matches.findIndex((m) => m.homeLineup[0].stats)
const unscored = open(demoStatsSeason()).matches.findIndex((m, i) => i !== scored && m.home !== 'alex' && m.away !== 'alex')
const slotAt = (season: Season, slot: number, match: number): Slot => open(season).matches[match].homeLineup[slot]

describe('stat scoring', () => {
  const settings = demoStatsSeason().settings
  const game = { goals: 2, behinds: 3, disposals: 20, tackles: 5, hitouts: 30, marks: 4 }

  it('scores each position on its own stats, an emergency as its position', () => {
    expect(statPointsFor(settings, 'F', game)).toBe(15)
    expect(statPointsFor(settings, 'M', game)).toBe(20)
    expect(statPointsFor(settings, 'T', game)).toBe(20)
    expect(statPointsFor(settings, 'ET', game)).toBe(20)
    expect(statPointsFor(settings, 'R', game)).toBe(38)
    expect(countedStats(settings, 'ER')).toEqual(['hitouts', 'marks'])
  })

  it('describes a position’s scoring from the season’s values', () => {
    expect(scoringRuleText(STANDARD_STAT_POINTS, 'F')).toBe('6 per goal, 1 per behind')
    expect(scoringRuleText({ ...STANDARD_STAT_POINTS, T: { tackles: 3 } }, 'T')).toBe('3 per tackle')
  })

  it('works out the points when a season enters stats', () => {
    const { season } = saveScores(demoStatsSeason(), 21, [
      { match: unscored, side: 'home', slot: 0, stats: { goals: 3, behinds: 2 } },
      { match: unscored, side: 'home', slot: 6, stats: { tackles: 7 } },
    ])
    expect(slotAt(season, 0, unscored)).toMatchObject({ points: 20, stats: { goals: 3, behinds: 2 } })
    expect(slotAt(season, 6, unscored).points).toBe(28)
  })

  it('takes one kind of score per season', () => {
    expect(() => saveScores(demoStatsSeason(), 21, [{ match: unscored, side: 'home', slot: 0, points: 40 }])).toThrow(/takes stats/)
    expect(() => saveScores(demoSeason, 21, [{ match: unscored, side: 'home', slot: 0, stats: { goals: 1 } }])).toThrow(/takes points/)
  })

  it('rejects negative stats; no stats clears the score, zeros score nothing', () => {
    const season = demoStatsSeason()
    expect(() => saveScores(season, 21, [{ match: scored, side: 'home', slot: 0, stats: { goals: -1 } }])).toThrow(/negative/)
    const cleared = saveScores(season, 21, [{ match: scored, side: 'home', slot: 0, stats: {} }]).season
    expect(slotAt(cleared, 0, scored).points).toBeNull()
    expect(slotAt(cleared, 0, scored).stats).toBeUndefined()
    const nothing = saveScores(season, 21, [{ match: scored, side: 'home', slot: 0, stats: { goals: 0 } }]).season
    expect(slotAt(nothing, 0, scored).points).toBe(0)
  })

  it('fixes player scoring once the season is under way', () => {
    const season = demoStatsSeason()
    const tackles3 = { ...season.settings, statPoints: { ...season.settings.statPoints, T: { tackles: 3 } } }

    expect(() => saveSettings(season, tackles3, season.status)).toThrow(/fixed for 2026/)
    expect(() => saveSettings(season, { ...season.settings, scoreEntry: 'points' }, season.status)).toThrow(/fixed/)
    // The same values spelt differently (a 0 written out) aren't a change, and other rules still can.
    const withZero = { ...season.settings, entryFee: 150, statPoints: { ...season.settings.statPoints, M: { disposals: 1, goals: 0 } } }
    expect(saveSettings(season, withZero, season.status).season.settings.entryFee).toBe(150)
  })

  it('lets player scoring change until the season starts', () => {
    const season = { ...demoStatsSeason(), status: 'drafting' as const }
    const { season: saved } = saveSettings(season, { ...season.settings, statPoints: { ...season.settings.statPoints, T: { tackles: 3 } } }, season.status)
    expect(saved.settings.statPoints.T).toEqual({ tackles: 3 })
  })

  it('rejects a stat worth less than nothing', () => {
    const season = { ...demoStatsSeason(), status: 'setup' as const }
    expect(() => saveSettings(season, { ...season.settings, statPoints: { ...season.settings.statPoints, F: { goals: -6 } } }, season.status)).toThrow(/less than nothing/)
  })

  it('starts a new season entering stats, with last season’s values', () => {
    const last = { ...demoSeason, settings: { ...demoSeason.settings, statPoints: { ...STANDARD_STAT_POINTS, T: { tackles: 3 } } } }
    const { season } = createSeason(last, { year: 2027, returningCoachIds: last.coaches.map((c) => c.id), newCoachNames: [], copyRules: true, copyPlayers: false })
    expect(season.settings.scoreEntry).toBe('stats')
    expect(season.settings.statPoints.T).toEqual({ tackles: 3 })
  })
})
