import { demoDraftSeason, demoSetupSeason } from '@/test-fixtures/demo-draft'
import { describe, expect, it } from 'vitest'
import { CommandError } from './command'
import { draftSlot, draftState, makePick, openDraft, undoPick } from './draft'
import { availablePlayers } from './list-rules'

const byPosition = (s: ReturnType<typeof demoSetupSeason>) =>
  [...s.coaches]
    .sort((a, b) => a.draftPosition - b.draftPosition)
    .map((c) => c.id)

describe('draft order', () => {
  it('snakes: first to last, then last to first', () => {
    const season = demoSetupSeason(3)
    const ids = byPosition(season)
    const n = ids.length
    expect(draftSlot(season, 1)).toEqual({
      overall: 1,
      round: 1,
      coachId: ids[0],
    })
    expect(draftSlot(season, n)).toEqual({
      overall: n,
      round: 1,
      coachId: ids[n - 1],
    })
    expect(draftSlot(season, n + 1)).toEqual({
      overall: n + 1,
      round: 2,
      coachId: ids[n - 1],
    })
    expect(draftSlot(season, 2 * n)).toEqual({
      overall: 2 * n,
      round: 2,
      coachId: ids[0],
    })
    expect(draftSlot(season, 2 * n + 1).coachId).toBe(ids[0])
  })
})

describe('openDraft', () => {
  it('opens a season being set up, with the first pick on the clock', () => {
    const result = openDraft(demoSetupSeason())
    expect(result.season.status).toBe('drafting')
    expect(result.action).toBe('draft')
    expect(draftState(result.season).next?.overall).toBe(1)
  })

  it('needs the AFL lists first', () => {
    expect(() => openDraft({ ...demoSetupSeason(), players: [] })).toThrow(
      'Import the AFL lists before the draft.'
    )
  })

  it('only opens once', () => {
    expect(() => openDraft(demoDraftSeason())).toThrow(CommandError)
  })
})

describe('makePick', () => {
  it('puts the player on the list as that round’s pick and moves the clock on', () => {
    const season = demoDraftSeason(9, 3)
    const { next } = draftState(season)
    const player = availablePlayers(season)[5]
    const result = makePick(season, { coachId: next!.coachId, player })

    expect(result.season.lists[next!.coachId].slice(-1)[0]).toEqual({
      pick: '2',
      player: player.player,
      club: player.club,
      change: false,
    })
    expect(result.detail).toBe(
      `Pick 10 (round 2): ${result.season.coaches.find((c) => c.id === next!.coachId)!.name} took ${player.player} (${player.club})`
    )
    expect(draftState(result.season).next?.overall).toBe(11)
  })

  it('refuses a coach who is not on the clock', () => {
    const season = demoDraftSeason(0)
    const other = byPosition(season)[1]
    expect(() =>
      makePick(season, { coachId: other, player: availablePlayers(season)[0] })
    ).toThrow(/It's .+'s pick\./)
  })

  it('refuses a player already taken or not in the pool', () => {
    const season = demoDraftSeason(1)
    const taken = Object.values(season.lists).flat()[0]
    const coachId = draftState(season).next!.coachId
    expect(() =>
      makePick(season, {
        coachId,
        player: { player: taken.player, club: taken.club },
      })
    ).toThrow(/already on/)
    expect(() =>
      makePick(season, { coachId, player: { player: 'Nobody', club: 'GEE' } })
    ).toThrow(/isn't in this season's AFL lists/)
  })

  it('ends the draft with the last pick', () => {
    const season = demoDraftSeason(2 * 8 - 1, 2)
    const result = makePick(season, {
      coachId: draftState(season).next!.coachId,
      player: availablePlayers(season)[0],
    })
    expect(result.season.status).toBe('in-season')
    expect(result.detail).toMatch(/The draft is complete\.$/)
    expect(draftState(result.season).next).toBeNull()
  })
})

describe('undoPick', () => {
  it('takes back the last pick and puts the clock back', () => {
    const season = demoDraftSeason(10, 3)
    const last = draftState(season).picks.slice(-1)[0]
    const result = undoPick(season)
    expect(draftState(result.season).picks).toHaveLength(9)
    expect(draftState(result.season).next).toEqual({
      overall: 10,
      round: 2,
      coachId: last.coachId,
    })
    expect(result.detail).toBe(
      `Pick 10 undone: ${last.player} is back in the pool`
    )
  })

  it('reopens a draft that just finished', () => {
    const done = demoDraftSeason(16, 2)
    expect(done.status).toBe('in-season')
    expect(undoPick(done).season.status).toBe('drafting')
  })

  it('has nothing to undo before the first pick', () => {
    expect(() => undoPick(demoDraftSeason(0))).toThrow(
      'No picks have been made yet.'
    )
  })
})
