import { demoDraftSeason } from '@/test-fixtures/demo-draft'
import { describe, expect, it } from 'vitest'
import type { PoolPlayer } from './list-rules'
import type { SlotCode } from './types'
import {
  adoptLocalWishes,
  applyWishChanges,
  isWished,
  jottingOn,
  matchesFilter,
  mergeWishChanges,
  moveWish,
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
const toggled = (l: Wish[], p: PoolPlayer) =>
  applyWishChanges(l, toggleWish(l, p))
const moved = (l: Wish[], p: PoolPlayer, to: PoolPlayer) =>
  applyWishChanges(l, moveWish(l, p, to))
const list = [a, b, c].reduce<Wish[]>(toggled, [])
const names = (l: Wish[]) => l.map((w) => w.player).join('')

describe('wish list', () => {
  it('adds at the bottom, and takes off when toggled again', () => {
    expect(names(list)).toBe('ABC')
    expect(names(toggled(list, b))).toBe('AC')
  })

  it('moves players by changing only the one moved', () => {
    const noted = applyWishChanges(list, noteWish(c, 'Kicks goals'))
    expect(moveWish(noted, c, b)).toEqual([{ ...c, rank: 1.5 }])
    expect(names(moved(noted, c, b))).toBe('ACB')
    expect(moved(noted, c, b)[1].note).toBe('Kicks goals')
    expect(names(moved(list, a, b))).toBe('BAC')
    expect(names(moved(list, a, c))).toBe('BCA')
    expect(names(moved(list, c, a))).toBe('CAB')
    expect(moveWish(list, a, a)).toEqual([])
  })

  it('numbers everyone again when two share a place', () => {
    const tied = list.map((w) => ({ ...w, rank: 1 }))
    expect(names(moved(tied, c, b))).toBe('ACB')
    expect(moved(tied, c, b).map((w) => w.rank)).toEqual([1, 2, 3])
  })

  it('tags a player with any number of positions, on the list or not', () => {
    let tagged = applyWishChanges(list, togglePosition(list, b, 'F'))
    tagged = applyWishChanges(tagged, togglePosition(tagged, b, 'M'))
    expect(jottingOn(tagged, b).positions).toEqual(['F', 'M'])
    expect(togglePosition(tagged, b, 'F')).toEqual([{ ...b, positions: ['M'] }])

    const d = { player: 'D', club: null }
    const other = applyWishChanges(tagged, togglePosition(tagged, d, 'R'))
    expect(isWished(other, d)).toBe(false)
    expect(jottingOn(other, d).positions).toEqual(['R'])
    expect(names(wishAvailability(demoDraftSeason(1), other))).toBe('ABC')
  })

  it('keeps a note when a player comes off the list, and puts them back at the bottom', () => {
    const off = toggled(applyWishChanges(list, noteWish(b, 'Quick')), b)
    expect(jottingOn(off, b)).toMatchObject({ note: 'Quick', wished: false })
    const back = toggled(off, b)
    expect(names(back)).toBe('ACB')
    expect(back[2].note).toBe('Quick')
  })

  it('marks a smokie, on or off the list', () => {
    const marked = applyWishChanges(list, toggleSmokie(list, b))
    expect(jottingOn(marked, b).smokie).toBe(true)
    expect(toggleSmokie(marked, b)).toEqual([{ ...b, smokie: false }])
    expect(jottingOn(toggled(marked, b), b)).toMatchObject({
      smokie: true,
      wished: false,
    })
  })

  it('merges changes a field at a time', () => {
    const merged = mergeWishChanges(
      [...noteWish(a, 'Qu'), { ...b, wished: true }],
      [...noteWish(a, 'Quick'), { ...b, rank: 4 }]
    )
    expect(merged).toEqual([
      { ...a, note: 'Quick' },
      { ...b, wished: true, rank: 4 },
    ])
  })

  it("brings in a browser's list without overwriting what's saved", () => {
    const saved = applyWishChanges(list, noteWish(a, 'Saved note'))
    const d = { player: 'D', club: 'STK' }
    const after = applyWishChanges(
      saved,
      adoptLocalWishes(saved, [
        { ...d, note: 'New', positions: ['R'], smokie: true },
        { ...b, note: 'Fills a gap' },
        { ...a, note: 'Local note', positions: ['F'] },
        { player: 'E', club: null, note: 'Only a note', wished: false },
      ])
    )
    expect(names(after.filter((w) => w.wished))).toBe('ABCD')
    expect(jottingOn(after, a)).toMatchObject({
      note: 'Saved note',
      positions: ['F'],
    })
    expect(jottingOn(after, b).note).toBe('Fills a gap')
    expect(jottingOn(after, d)).toMatchObject({ note: 'New', smokie: true })
    expect(isWished(after, { player: 'E', club: null })).toBe(false)
    // Nothing left to bring in the second time.
    expect(adoptLocalWishes(after, [{ ...d, note: 'New' }, b])).toEqual([])
  })

  it('says who has taken a player', () => {
    const season = demoDraftSeason(1)
    const [free] = season.players.slice(-1)
    const wishes = [season.lists.alex[0], free].reduce<Wish[]>(toggled, [])
    expect(wishAvailability(season, wishes).map((w) => w.takenBy)).toEqual([
      'alex',
      null,
    ])
  })
})

describe('filtering the wish list', () => {
  const wishes: Record<string, Pick<Wish, 'positions' | 'smokie'>> = {
    forward: { positions: ['F'], smokie: false },
    smokieForward: { positions: ['F'], smokie: true },
    smokieMid: { positions: ['M', 'T'], smokie: true },
    smokie: { positions: [], smokie: true },
    untagged: { positions: [], smokie: false },
  }
  const shown = (positions: SlotCode[], smokies: boolean) =>
    Object.entries(wishes).flatMap(([name, w]) =>
      matchesFilter(w, { positions, smokies }) ? [name] : []
    )

  it('shows everyone until something is chosen', () => {
    expect(shown([], false)).toEqual(Object.keys(wishes))
  })

  it('takes any of the positions', () => {
    expect(shown(['F'], false)).toEqual(['forward', 'smokieForward'])
    expect(shown(['F', 'M'], false)).toEqual([
      'forward',
      'smokieForward',
      'smokieMid',
    ])
  })

  it('narrows whatever the positions leave to smokies', () => {
    expect(shown([], true)).toEqual(['smokieForward', 'smokieMid', 'smokie'])
    expect(shown(['F'], true)).toEqual(['smokieForward'])
    expect(shown(['F', 'M'], true)).toEqual(['smokieForward', 'smokieMid'])
    expect(shown(['R'], true)).toEqual([])
  })
})
