import { describe, expect, it } from 'vitest'
import { demoSeason } from '@/test-fixtures/demo-season'
import { CLUBS } from './afl-import'
import {
  carryOverLineups,
  defaultLineup,
  effectiveLineup,
  eligiblePlayers,
  isNamed,
  isOpenForTeams,
  lineupOf,
  submitLineup,
  teamRounds,
} from './lineup-rules'
import { applyListChange, availablePlayers } from './list-rules'
import { saveScores } from './season-commands'

/** When teams are sent in these tests. The demo rounds have no lockout times. */
const now = new Date('2026-08-20T10:00:00Z')
const r21 = () => demoSeason.rounds.find((r) => r.round === 21)!
const r20 = () => demoSeason.rounds.find((r) => r.round === 20)!

describe('naming a team (rule 2.6)', () => {
  it('is open until the round locks or scores come in', () => {
    expect(isOpenForTeams(demoSeason, 21, now)).toBe(true)
    expect(isOpenForTeams(demoSeason, 20, now)).toBe(false)
  })

  it('offers a coach the open rounds, and an admin locked ones too until scores go in', () => {
    const locksAt = '2026-08-21T09:20:00.000Z'
    const season = { ...demoSeason, rounds: demoSeason.rounds.map((r) => (r.round === 21 ? { ...r, locksAt } : r)) }
    const late = new Date('2026-08-21T10:00:00Z')
    const rounds = (admin: boolean, s = season) => teamRounds(s, 'alex', late, admin).map((r) => [r.round.round, r.override])

    expect(teamRounds(season, 'alex', now, false).map((r) => r.round.round)).toEqual([21])
    expect(rounds(false)).toEqual([])
    expect(rounds(true)).toEqual([[21, true]])
    // Never a round with scores (naming a team clears them), nor one an admin locked.
    expect(rounds(true, { ...season, lockedRounds: [21] })).toEqual([])
    expect(rounds(true).some(([round]) => round === 20)).toBe(false)
  })

  it('locks at the round’s lockout time, the AFL round’s first bounce', () => {
    const locksAt = '2026-08-21T09:20:00.000Z'
    const season = { ...demoSeason, rounds: demoSeason.rounds.map((r) => (r.round === 21 ? { ...r, locksAt } : r)) }
    expect(isOpenForTeams(season, 21, new Date('2026-08-21T09:19:59Z'))).toBe(true)
    expect(isOpenForTeams(season, 21, new Date(locksAt))).toBe(false)
    const own = eligiblePlayers(season, 'alex', 21).slice(0, 12).map(({ player, club }) => ({ player, club }))
    const late = new Date('2026-08-21T10:00:00Z')
    expect(() => submitLineup(season, { round: 21, coachId: 'alex', picks: own }, late)).toThrow(/locked/)
    expect(submitLineup(season, { round: 21, coachId: 'alex', picks: own, override: true }, late).detail).toContain('admin override')
  })

  it('starts from last round’s team with scores cleared', () => {
    const { slots, from } = defaultLineup(demoSeason, 21, 'alex')
    expect(from).toBe(20)
    const last = lineupOf(r20(), 'alex')!
    expect(slots.map((s) => s.player)).toEqual(
      last.map((s) => (eligiblePlayers(demoSeason, 'alex', 21).some((p) => p.player === s.player) ? s.player : ''))
    )
    expect(slots.every((s) => s.points === null)).toBe(true)
  })

  it('leaves a delisted player out of the default', () => {
    const out = lineupOf(r20(), 'alex')!.find((s) => s.player)!
    const pick = demoSeason.lists.alex.find((p) => p.player === out.player && !p.delisted)!
    const { season } = applyListChange(demoSeason, { coachId: 'alex', outPick: pick.pick, incoming: availablePlayers(demoSeason)[0], fromRound: 21 })
    expect(defaultLineup(season, 21, 'alex').slots.some((s) => s.player === out.player)).toBe(false)
  })

  it('carries the last team over for a coach who names none, and scores count against it', () => {
    expect(isNamed(lineupOf(r21(), 'alex'))).toBe(false)
    expect(effectiveLineup(demoSeason, r21(), 'alex')).toEqual(defaultLineup(demoSeason, 21, 'alex').slots)
    const { coaches } = carryOverLineups(demoSeason, 21)
    expect(coaches).toEqual(['alex'])

    const seat = r21().matches.findIndex((m) => m.home === 'alex' || m.away === 'alex')
    const side = r21().matches[seat].home === 'alex' ? 'home' : 'away'
    const { season, detail } = saveScores(demoSeason, 21, [{ match: seat, side, slot: 0, points: 50 }])
    expect(lineupOf(season.rounds.find((r) => r.round === 21)!, 'alex')![0]).toMatchObject({ points: 50 })
    expect(detail).toContain('1 team carried over')
  })

  it('names a team from the coach’s own eligible list', () => {
    const picks = eligiblePlayers(demoSeason, 'alex', 21).slice(0, 12).map(({ player, club }) => ({ player, club }))
    const { season, action, detail } = submitLineup(demoSeason, { round: 21, coachId: 'alex', picks }, now)
    expect(lineupOf(season.rounds.find((r) => r.round === 21)!, 'alex')!.map((s) => s.player)).toEqual(picks.map((p) => p.player))
    expect(action).toBe('lineup')
    expect(detail).toBe('Alex: team named for round 21')
  })

  it('refuses a player whose club has a bye, even by an override', () => {
    const own = eligiblePlayers(demoSeason, 'alex', 21).map(({ player, club }) => ({ player, club }))
    const season = { ...demoSeason, aflByes: { 21: [own[0].club!] } }
    for (const override of [false, true])
      expect(() => submitLineup(season, { round: 21, coachId: 'alex', picks: own.slice(0, 12), override }, now)).toThrow(
        `${own[0].player} can't play in round 21: ${CLUBS[own[0].club!]} have a bye.`
      )
    const playing = own.filter((p) => p.club !== own[0].club).slice(0, 12)
    expect(() => submitLineup(season, { round: 21, coachId: 'alex', picks: playing }, now)).not.toThrow()
  })

  it('keeps players with a bye in a team that carries over, so they’re back next round', () => {
    const { slots } = defaultLineup(demoSeason, 21, 'alex')
    const season = { ...demoSeason, aflByes: { 21: [slots.find((s) => s.club)!.club!] } }
    expect(defaultLineup(season, 21, 'alex').slots).toEqual(slots)
    const carried = carryOverLineups(season, 21).season.rounds.find((r) => r.round === 21)!
    expect(lineupOf(carried, 'alex')).toEqual(slots)
  })

  it('never lets an admin override name a team in a locked or scored round', () => {
    const own = eligiblePlayers(demoSeason, 'alex', 21).slice(0, 12).map(({ player, club }) => ({ player, club }))
    // Round 20 has its scores in: naming a team would wipe alex's.
    const unlocked = { ...demoSeason, lockedRounds: [] }
    expect(() => submitLineup(unlocked, { round: 20, coachId: 'alex', picks: own, override: true }, now)).toThrow(
      "Teams for round 20 can't change: its scores are in, and naming a team would clear them."
    )
    const locked = { ...demoSeason, lockedRounds: [21] }
    expect(() => submitLineup(locked, { round: 21, coachId: 'alex', picks: own, override: true }, now)).toThrow(
      "Teams for round 21 can't change: the round is locked."
    )
  })

  it('refuses players off the list, doubles, gaps and locked rounds', () => {
    const own = eligiblePlayers(demoSeason, 'alex', 21).slice(0, 12).map(({ player, club }) => ({ player, club }))
    const someoneElse = demoSeason.lists.billie[0]
    expect(() => submitLineup(demoSeason, { round: 21, coachId: 'alex', picks: [someoneElse, ...own.slice(1)] }, now)).toThrow(/isn't on your list/)
    expect(() => submitLineup(demoSeason, { round: 21, coachId: 'alex', picks: [own[0], own[0], ...own.slice(2)] }, now)).toThrow(/twice/)
    expect(() => submitLineup(demoSeason, { round: 21, coachId: 'alex', picks: [null, ...own.slice(1)] }, now)).toThrow(/every starting position/)
    expect(() => submitLineup(demoSeason, { round: 20, coachId: 'alex', picks: own }, now)).toThrow(/locked/)
    // Emergencies may be left blank.
    expect(() => submitLineup(demoSeason, { round: 21, coachId: 'alex', picks: [...own.slice(0, 8), null, null, null, null] }, now)).not.toThrow()
  })
})
