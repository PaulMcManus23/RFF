// Two people working from the same page: neither undoes the other's change without being told.
// The same cases as C# MergeTests.
import { describe, expect, it } from 'vitest'
import { demoSeason, demoStatsSeason } from '@/test-fixtures/demo-season'
import { ChangedError } from './command'
import { mergeStats } from './merges'
import { draftOrder, saveScores, saveSettings, setDraftOrder, type ScoreEdit } from './season-commands'
import type { Season, Slot } from './types'

/** The last round's first match, whose home team is named, with no scores in it. */
function open(season: Season): { season: Season; round: number; slot: (s: Season, i: number) => Slot; edit: (seen: Season, i: number) => ScoreEdit } {
  const round = season.rounds.filter((r) => !season.lockedRounds.includes(r.round)).slice(-1)[0].round
  const matches = (s: Season) => s.rounds.find((r) => r.round === round)!.matches
  const match = matches(season).findIndex((m) => m.homeLineup.some((s) => s.player))
  const blank = {
    ...season,
    rounds: season.rounds.map((r) =>
      r.round !== round ? r : { ...r, matches: r.matches.map((m) => ({ ...m, homeLineup: m.homeLineup.map((s) => ({ ...s, points: null, stats: undefined })) })) }
    ),
  }
  const slot = (s: Season, i: number) => matches(s)[match].homeLineup[i]
  const edit = (seen: Season, i: number): ScoreEdit => {
    const { player, club, points, stats } = slot(seen, i)
    return { match, side: 'home', slot: i, player, club, was: { points, stats } }
  }
  return { season: blank, round, slot, edit }
}

describe('scores', () => {
  const { season, round, slot, edit } = open({ ...demoSeason, settings: { ...demoSeason.settings, scoreEntry: 'points' } })

  it('for different players both stay', () => {
    const first = saveScores(season, round, [{ ...edit(season, 0), points: 40 }]).season
    const both = saveScores(first, round, [{ ...edit(season, 1), points: 50 }]).season
    expect([slot(both, 0).points, slot(both, 1).points]).toEqual([40, 50])
  })

  it('shows a score someone else changed, and goes over it only once it has been seen', () => {
    const first = saveScores(season, round, [{ ...edit(season, 0), points: 40 }]).season
    const late = () => saveScores(first, round, [{ ...edit(season, 0), points: 45 }])
    expect(late).toThrow(ChangedError)
    expect(late).toThrow(`Someone else changed this while you had it open: ${slot(season, 0).player} (now 40). Save again to use yours.`)
    expect(slot(saveScores(first, round, [{ ...edit(first, 0), points: 45 }]).season, 0).points).toBe(45)
  })

  it('is no clash when both entered the same score', () => {
    const save = (s: Season) => saveScores(s, round, [{ ...edit(season, 0), points: 40 }]).season
    expect(slot(save(save(season)), 0).points).toBe(40)
  })

  it('follow their player when the team changes, and never land on anyone else', () => {
    const change = (f: (s: Slot, i: number) => Slot): Season => ({
      ...season,
      rounds: season.rounds.map((r) =>
        r.round !== round ? r : { ...r, matches: r.matches.map((m, mi) => (mi !== edit(season, 0).match ? m : { ...m, homeLineup: m.homeLineup.map(f) })) }
      ),
    })
    const [a, b] = [slot(season, 0), slot(season, 1)]
    const mine = { ...edit(season, 0), points: 40 }
    const swapped = change((s, i) => (i === 0 ? { ...s, player: b.player, club: b.club } : i === 1 ? { ...s, player: a.player, club: a.club } : s))
    const saved = saveScores(swapped, round, [mine]).season
    expect(slot(saved, 1)).toMatchObject({ player: a.player, points: 40 })
    expect(slot(saved, 0).points).toBeNull()

    const gone = change((s, i) => (i === 0 ? { ...s, player: 'Someone New' } : s))
    expect(() => saveScores(gone, round, [mine])).toThrow(`${a.player} isn't in that team any more`)
  })
})

describe('stats', () => {
  const { season, round, slot, edit } = open(demoStatsSeason())

  it('merge one stat at a time', () => {
    const goals = saveScores(season, round, [{ ...edit(season, 0), stats: { goals: 3 } }]).season
    const both = saveScores(goals, round, [{ ...edit(season, 0), stats: { behinds: 2 } }]).season
    expect(slot(both, 0)).toMatchObject({ points: 20, stats: { goals: 3, behinds: 2 } })
    expect(() => saveScores(both, round, [{ ...edit(season, 0), stats: { goals: 4 } }])).toThrow(ChangedError)
  })

  it('keep what the other person cleared or left alone', () => {
    expect(mergeStats({ goals: 1, behinds: 2 }, { goals: 1, behinds: 5 }, { behinds: 2 })).toEqual({ stats: { behinds: 5 }, clash: false })
    expect(mergeStats({ goals: 1 }, {}, { goals: 2 })).toEqual({ stats: {}, clash: true })
  })
})

describe('settings', () => {
  const season = demoSeason
  const { settings, status } = season
  const seen = { settings, status }

  it('that differ both stay', () => {
    const fee = saveSettings(season, { ...settings, entryFee: 75 }, status, seen).season
    const both = saveSettings(fee, { ...settings, prizeSplit: [0.5, 0.3, 0.2] }, status, seen).season
    expect(both.settings).toEqual({ ...settings, entryFee: 75, prizeSplit: [0.5, 0.3, 0.2] })
  })

  it('someone else changed are named, not overwritten', () => {
    const first = saveSettings(season, { ...settings, entryFee: 75 }, status, seen).season
    const mine = { ...settings, entryFee: 80 }
    expect(() => saveSettings(first, mine, status, seen)).toThrow('Someone else changed this while you had it open: entry fee. Save again to use yours.')
    expect(saveSettings(first, mine, status, { settings: first.settings, status }).season.settings.entryFee).toBe(80)
  })

  it("leave a status alone that wasn't touched", () => {
    const finals: Season = { ...season, status: 'finals' }
    expect(saveSettings(finals, { ...settings, entryFee: 75 }, status, seen).season.status).toBe('finals')
  })
})

describe('the draft order', () => {
  it("isn't overwritten when it changed since it was seen", () => {
    const setup: Season = { ...demoSeason, status: 'setup' }
    const was = draftOrder(setup)
    const swap = ([a, b, ...rest]: string[]) => [b, a, ...rest]
    const first = setDraftOrder(setup, swap(was), was).season
    const reversed = [...was].reverse()
    expect(() => setDraftOrder(first, reversed, was)).toThrow(ChangedError)
    expect(draftOrder(setDraftOrder(first, reversed, swap(was)).season)).toEqual(reversed)
  })
})
