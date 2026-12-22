import { demoSeason } from '@/test-fixtures/demo-season'
import { describe, expect, it } from 'vitest'
import { matchResult } from './compute'
import { fromJson } from './season-json'
import type { Season } from './types'

/** A season as the API sends it: JSON with every null left out. */
const asSent = (season: Season): Season =>
  JSON.parse(JSON.stringify(season, (_, v) => (v === null ? undefined : v)))

describe('fromJson', () => {
  it('brings an emergency in for a starter whose score the API left out', () => {
    const season = structuredClone(demoSeason)
    const lineup = season.rounds[0].matches[0].homeLineup
    const starter = lineup.findIndex((s) => s.pos === 'F')
    const emergency = lineup.findIndex((s) => s.pos === 'EF')
    lineup[starter].points = null
    lineup[emergency].points = 50
    const expected = matchResult(season.rounds[0].matches[0]).homeTotal

    const sent = asSent(season)
    expect('points' in sent.rounds[0].matches[0].homeLineup[starter]).toBe(
      false
    )
    expect(matchResult(fromJson(sent).rounds[0].matches[0]).homeTotal).toBe(
      expected
    )
  })

  it('restores the other nulls the API leaves out', () => {
    const season = fromJson(asSent(structuredClone(demoSeason)))
    for (const s of season.rounds.flatMap((r) =>
      r.matches.flatMap((m) => [...m.homeLineup, ...m.awayLineup])
    ))
      expect(s.points === undefined || s.club === undefined).toBe(false)
    for (const h of season.honourRoll) expect(h.runnerUp).not.toBeUndefined()
  })

  it('restores the missing away side of a bye', () => {
    const [round, ...rest] = demoSeason.rounds
    const bye = { ...round.matches[0], away: null, awayLineup: [] }
    const season = { ...demoSeason, rounds: [{ ...round, matches: [bye] }, ...rest] }
    expect(fromJson(asSent(season)).rounds[0].matches[0].away).toBeNull()
  })
})
