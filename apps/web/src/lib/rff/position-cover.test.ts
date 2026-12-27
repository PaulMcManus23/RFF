import { demoSetupSeason } from '@/test-fixtures/demo-draft'
import type { SlotCode } from './types'
import { describe, expect, it } from 'vitest'
import { byeCover, positionCover } from './position-cover'

describe('position cover', () => {
  it('counts a player at every position they could fill, against places in a team', () => {
    expect(positionCover(demoSetupSeason(), [['F'], ['F', 'M'], []])).toEqual([
      { position: 'F', could: 2, needed: 3 },
      { position: 'M', could: 1, needed: 3 },
      { position: 'T', could: 0, needed: 1 },
      { position: 'R', could: 0, needed: 1 },
    ])
  })
})

describe('bye cover', () => {
  const season = { ...demoSetupSeason(), aflByes: { 12: ['ADE', 'COL'], 13: ['CAR'] } }
  const at = (club: string | null, ...positions: SlotCode[]) => ({ club, positions })
  const short = (players: ReturnType<typeof at>[]) => byeCover(season, players).map((r) => r.short)

  it('says who a round leaves out and the positions that go short', () => {
    const off = at('ADE', 'R')
    const [round] = byeCover(season, [off, at('GEE', 'F'), at('COL')])
    expect(round).toMatchObject({ round: 12, clubs: ['ADE', 'COL'], short: [{ position: 'R', could: 0, needed: 1 }] })
    expect(round.off).toEqual([off, at('COL')])
  })

  it('isn’t short while someone else covers the position', () => {
    expect(short([at('ADE', 'R'), at('GEE', 'M', 'R')])).toEqual([[], []])
  })

  it('leaves out a position that’s short anyway, unless a bye makes it shorter', () => {
    expect(short([at('GEE', 'F'), at(null, 'M')])).toEqual([[], []])
    expect(short([at('GEE', 'F'), at('CAR', 'F')])).toEqual([[], [{ position: 'F', could: 1, needed: 3 }]])
  })
})
