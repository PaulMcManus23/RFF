import { describe, expect, it } from 'vitest'
import { demoSeason } from '@/test-fixtures/demo-season'
import type { Season } from './types'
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
    expect(same).toEqual({ added: [], moved: [], removed: [], unchanged: 2, respelled: [] })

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

describe('AFL ids', () => {
  const template = demoSeason.lists.alex[0]
  const seasonWith = (players: Season['players'], listed: Season['players'] = players): Season => ({
    ...demoSeason,
    players,
    lists: { alex: listed.map(({ player, club }) => ({ ...template, player, club })) },
  })

  it('adds ids to the pool and says how many', () => {
    const season = seasonWith([{ player: 'Sam Lee', club: 'GCS' }])
    const { season: next, detail } = importPlayers(season, [{ player: 'Sam Lee', club: 'GCS', aflId: 7 }])
    expect(next.players).toEqual([{ player: 'Sam Lee', club: 'GCS', aflId: 7 }])
    expect(detail).toBe('AFL lists imported: 0 new, 0 changed club, 0 removed, 1 linked to their AFL profile')
  })

  it('keeps known ids when a pasted list has none, for traded and kept players too', () => {
    const season = seasonWith([
      { player: 'Sam Lee', club: 'GCS', aflId: 7 },
      { player: 'Max Jones', club: 'MEL', aflId: 8 },
      { player: 'Al Bee', club: 'GWS', aflId: 9 },
    ])
    const { season: next } = importPlayers(season, [{ player: 'Sam Lee', club: 'GCS' }, { player: 'Max Jones', club: 'SYD' }])
    expect(next.players.map((p) => [p.player, p.club, p.aflId])).toEqual([['Sam Lee', 'GCS', 7], ['Max Jones', 'SYD', 8], ['Al Bee', 'GWS', 9]])
  })

  it("matches the AFL's spelling to ours and keeps ours, then follows the id", () => {
    const season = seasonWith([{ player: 'Cam Reyner', club: 'BRI' }])
    const rows = [{ player: 'Cameron Reyner', club: 'BRI', aflId: 7 }]
    expect(diffAflList(season, rows)).toEqual({
      added: [], moved: [], removed: [], unchanged: 1, respelled: [{ player: 'Cam Reyner', import: 'Cameron Reyner' }],
    })
    const { season: next } = importPlayers(season, rows)
    expect(next.players).toEqual([{ player: 'Cam Reyner', club: 'BRI', aflId: 7 }])

    const { season: traded } = importPlayers(next, [{ player: 'Cameron Reyner', club: 'SYD', aflId: 7 }])
    expect(traded.players).toEqual([{ player: 'Cam Reyner', club: 'SYD', aflId: 7 }])
    expect(traded.lists.alex[0]).toMatchObject({ player: 'Cam Reyner', club: 'SYD' })
  })

  it("doesn't guess a spelling two players could have, or without ids", () => {
    const season = seasonWith([{ player: 'Jo Smith', club: 'BRI' }])
    const two = [{ player: 'John Smith', club: 'BRI', aflId: 1 }, { player: 'Jack Smith', club: 'BRI', aflId: 2 }]
    expect(diffAflList(season, two).added).toHaveLength(2)
    expect(diffAflList(season, [{ player: 'John Smith', club: 'BRI' }]).added).toHaveLength(1)
  })

  it('tells namesakes apart by id when one is traded to a club that had the other', () => {
    const season = seasonWith([{ player: 'Max King', club: 'STK', aflId: 1 }, { player: 'Max King', club: 'SYD', aflId: 2 }])
    const { season: next } = importPlayers(season, [{ player: 'Max King', club: 'SYD', aflId: 1 }, { player: 'Max King', club: 'GEE', aflId: 2 }])
    expect(next.lists.alex.map((e) => e.club)).toEqual(['SYD', 'GEE'])
  })
})
