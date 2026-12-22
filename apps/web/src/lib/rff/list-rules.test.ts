import { describe, expect, it } from 'vitest'
import { demoSeason } from '@/test-fixtures/demo-season'
import { applyListChange, availablePlayers, changesLeft, ListChangeError, listSummary, playerKey, takenPlayers } from './list-rules'

const free = () => availablePlayers(demoSeason)

describe('list changes', () => {
  it('excludes every listed and delisted player from the available pool', () => {
    const taken = takenPlayers(demoSeason)
    expect([...taken.values()].some((t) => t.entry.delisted)).toBe(true)
    for (const p of free()) expect(taken.has(playerKey(p))).toBe(false)
  })

  it('delists the outgoing player and adds the replacement as the next D pick', () => {
    const incoming = free()[0]
    const { season, action, detail } = applyListChange(demoSeason, { coachId: 'billie', outPick: '1', incoming, fromRound: 21 })
    const list = season.lists.billie
    expect(list.find((p) => p.pick === '1')?.delisted).toBe(true)
    expect(list.slice(-1)[0]).toMatchObject({ pick: 'D2', player: incoming.player, change: true, fromRound: 21 })
    expect(changesLeft(season, 'billie')).toBe(changesLeft(demoSeason, 'billie') - 1)
    expect(action).toBe('list-change')
    expect(detail).toContain(incoming.player)
    // The delisted player never comes back into the pool.
    expect(availablePlayers(season).some((p) => p.player === list[0].player)).toBe(false)
  })

  it('refuses a player who is already taken', () => {
    const taken = demoSeason.lists.casey[0]
    expect(() => applyListChange(demoSeason, { coachId: 'billie', outPick: '2', incoming: taken, fromRound: 21 })).toThrow(ListChangeError)
  })

  it('refuses a player already delisted', () => {
    const dead = demoSeason.lists.alex.find((p) => p.delisted)!
    expect(() => applyListChange(demoSeason, { coachId: 'alex', outPick: dead.pick, incoming: free()[0], fromRound: 21 })).toThrow(/already delisted/)
  })

  it('refuses a round the season does not have', () => {
    const change = { coachId: 'billie', outPick: '1', incoming: free()[0] }
    expect(() => applyListChange(demoSeason, { ...change, fromRound: 0 })).toThrow('2026 has no round 0.')
    expect(() => applyListChange(demoSeason, { ...change, fromRound: 99 })).toThrow('2026 has no round 99.')
    expect(() => applyListChange({ ...demoSeason, lists: {} }, { ...change, fromRound: 0 })).toThrow(/no list/)
  })

  it('stops at the season limit unless an admin overrides', () => {
    let s = demoSeason
    while (changesLeft(s, 'drew') > 0) {
      const out = s.lists.drew.find((p) => !p.delisted)!
      s = applyListChange(s, { coachId: 'drew', outPick: out.pick, incoming: availablePlayers(s)[0], fromRound: 21 }).season
    }
    const out = s.lists.drew.find((p) => !p.delisted)!
    const change = { coachId: 'drew', outPick: out.pick, incoming: availablePlayers(s)[0], fromRound: 21 }
    expect(() => applyListChange(s, change)).toThrow(/changes have been used/)
    expect(applyListChange(s, { ...change, override: true }).detail).toMatch(/admin override/)
  })

  it('summarises a list', () => {
    const sum = listSummary(demoSeason, 'alex')
    expect(sum.used).toBe(2)
    expect(sum.left).toBe(3)
    expect(sum.active).toBe(20)
  })
})
