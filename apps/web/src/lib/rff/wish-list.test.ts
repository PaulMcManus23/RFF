import { demoDraftSeason } from '@/test-fixtures/demo-draft'
import { describe, expect, it } from 'vitest'
import {
  moveWish,
  isWished,
  jottingOn,
  noteWish,
  togglePosition,
  toggleSmokie,
  toggleWish,
  wishAvailability,
  type Wish,
} from './wish-list'

const a = { player: 'A', club: 'ADE' }
const b = { player: 'B', club: 'BRI' }
const c = { player: 'C', club: null }
const list = [a, b, c].reduce<Wish[]>(toggleWish, [])
const names = (l: Wish[]) => l.map((w) => w.player).join('')

describe('wish list', () => {
  it('adds at the bottom, and takes off when toggled again', () => {
    expect(names(list)).toBe('ABC')
    expect(names(toggleWish(list, b))).toBe('AC')
  })

  it('moves players up and down, keeping their notes', () => {
    const noted = noteWish(list, c, 'Kicks goals')
    const moved = moveWish(noted, c, b)
    expect(names(moved)).toBe('ACB')
    expect(moved[1].note).toBe('Kicks goals')
    expect(names(moveWish(list, a, b))).toBe('BAC')
    expect(moveWish(list, a, a)).toBe(list)
  })

  it('tags a player with any number of positions, on the list or not', () => {
    const season = demoDraftSeason(1)
    let tagged = togglePosition(list, b, 'F')
    tagged = togglePosition(tagged, b, 'M')
    expect(jottingOn(tagged, b).positions).toEqual(['F', 'M'])
    expect(jottingOn(togglePosition(tagged, b, 'F'), b).positions).toEqual(['M'])

    const other = togglePosition(tagged, { player: 'D', club: null }, 'R')
    expect(isWished(other, { player: 'D', club: null })).toBe(false)
    expect(names(wishAvailability(season, other))).toBe('ABC')
  })

  it('keeps a note and positions when a player comes off the list', () => {
    const jotted = togglePosition(noteWish(list, b, 'Quick'), b, 'T')
    const off = toggleWish(jotted, b)
    expect(isWished(off, b)).toBe(false)
    expect(jottingOn(off, b)).toMatchObject({ note: 'Quick', positions: ['T'] })
    const back = toggleWish(off, b)
    expect(names(back)).toBe('ACB')
    expect(back[2]).toEqual({ ...b, note: 'Quick', positions: ['T'] })
  })

  it('marks a smokie, on or off the list', () => {
    const marked = toggleSmokie(list, b)
    expect(jottingOn(marked, b).smokie).toBe(true)
    expect(jottingOn(toggleSmokie(marked, b), b).smokie).toBe(false)
    expect(jottingOn(toggleWish(marked, b), b)).toMatchObject({
      smokie: true,
      wished: false,
    })
  })

  it('says who has taken a player', () => {
    const season = demoDraftSeason(1)
    const [free] = season.players.slice(-1)
    const taken = season.lists.alex[0]
    const wishes = [taken, free].reduce<Wish[]>(toggleWish, [])
    expect(wishAvailability(season, wishes).map((w) => w.takenBy)).toEqual([
      'alex',
      null,
    ])
  })
})
