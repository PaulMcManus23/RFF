import { describe, expect, it } from 'vitest'
import { demoSeason } from '@/test-fixtures/demo-season'
import { diffAflList, importPlayers, parseAflList } from './afl-import'

describe('AFL list import', () => {
  it('reads codes, club names, the old (CLUB) style and CSV headers', () => {
    const { rows, errors } = parseAflList('player,club\nNick Smith, COL\nMax Jones (Melbourne)\nSam Lee\tGold Coast\nBad Line\nTom Nobody, Nowhere\nNick Smith, COL')
    expect(rows).toEqual([
      { player: 'Nick Smith', club: 'COL' },
      { player: 'Max Jones', club: 'MEL' },
      { player: 'Sam Lee', club: 'GCS' },
    ])
    expect(errors.map((e) => e.reason)).toEqual(['Expected "Name, CLUB"', 'Unknown club "Nowhere"', 'Listed twice'])
  })

  it('diffs against the pool and keeps listed players that drop out', () => {
    const listed = demoSeason.lists.alex[0]
    const keep = demoSeason.players.filter((p) => p.player !== listed.player).slice(0, 50)
    const traded = { ...keep[0], club: keep[0].club === 'SYD' ? 'GEE' : 'SYD' }
    const rows = [traded, ...keep.slice(1), { player: 'Brand New', club: 'RIC' }]
    const diff = diffAflList(demoSeason, rows)
    expect(diff.added).toEqual([{ player: 'Brand New', club: 'RIC' }])
    expect(diff.moved).toHaveLength(1)
    expect(diff.removed.find((r) => r.player === listed.player)?.onList).toBe(true)

    const { season: next } = importPlayers(demoSeason, rows)
    expect(next.players.some((p) => p.player === listed.player)).toBe(true)
    expect(next.players.some((p) => p.player === 'Brand New')).toBe(true)
  })
})
