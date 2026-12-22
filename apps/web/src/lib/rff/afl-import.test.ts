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
      .map((p) => ({ player: p.player, club: p.club ?? 'SYD' }))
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

  it('takes two players with the same name at different clubs', () => {
    const { rows, errors } = parseAflList('Max King, STK\nMax King, SYD\nmax king, STK')
    expect(rows).toEqual([
      { player: 'Max King', club: 'STK' },
      { player: 'Max King', club: 'SYD' },
    ])
    expect(errors.map((e) => e.reason)).toEqual(['Listed twice'])
  })

  it('matches namesakes on club, and trades the one that moved', () => {
    const template = demoSeason.lists.alex[0]
    const season = {
      ...demoSeason,
      players: [
        { player: 'Max King', club: 'STK' },
        { player: 'Max King', club: 'SYD' },
      ],
      lists: {
        alex: [
          { ...template, player: 'Max King', club: 'STK' },
          { ...template, player: 'Max King', club: 'SYD' },
        ],
      },
    }
    const same = diffAflList(season, season.players)
    expect(same).toEqual({ added: [], moved: [], removed: [], unchanged: 2 })

    const rows = [
      { player: 'Max King', club: 'STK' },
      { player: 'Max King', club: 'GEE' },
    ]
    expect(diffAflList(season, rows).moved).toEqual([{ player: 'Max King', from: 'SYD', to: 'GEE' }])
    const { season: next } = importPlayers(season, rows)
    expect(next.lists.alex.map((e) => e.club)).toEqual(['STK', 'GEE'])
  })

  it('adds a namesake rather than guessing which one was traded', () => {
    const season = { ...demoSeason, players: [{ player: 'Max King', club: 'SYD' }], lists: {} }
    const diff = diffAflList(season, [
      { player: 'Max King', club: 'STK' },
      { player: 'Max King', club: 'GEE' },
    ])
    expect(diff.added).toHaveLength(2)
    expect(diff.moved).toEqual([])
    expect(diff.removed).toEqual([{ player: 'Max King', club: 'SYD', onList: false }])
  })
})
