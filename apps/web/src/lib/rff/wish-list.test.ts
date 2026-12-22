import { demoDraftSeason } from '@/test-fixtures/demo-draft'
import { describe, expect, it } from 'vitest'
import {
  moveWish,
  noteWish,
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
