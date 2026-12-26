import { createDemoGateway } from '@/test-fixtures/demo-season'
import { beforeEach, describe, expect, it } from 'vitest'
import { withLocalWishLists } from './local-wish-lists'

const KEY = 'rff.wish-lists'
const kept = () => JSON.parse(localStorage.getItem(KEY)!)

describe('wish lists left in the browser', () => {
  beforeEach(() =>
    localStorage.setItem(
      KEY,
      JSON.stringify({
        '2026|alex': [
          { player: 'A', club: 'ADE', note: 'Quick' },
          { player: 'B', club: null, note: '', positions: ['R'] },
        ],
        '2026|casey': [{ player: 'C', club: null, note: '' }],
      })
    )
  )

  it("moves a coach's list to their saved one, once, and leaves other people's", async () => {
    const inner = createDemoGateway()
    const gateway = withLocalWishLists(inner)

    const all = await gateway.getJottings(2026, 'alex')

    expect(all.map((w) => [w.player, w.note, w.wished])).toEqual([
      ['A', 'Quick', true],
      ['B', '', true],
    ])
    expect(await inner.getJottings(2026, 'alex')).toEqual(all)
    expect(Object.keys(kept())).toEqual(['2026|casey'])
    expect(await gateway.getJottings(2026, 'alex')).toEqual(all)
  })

  it("keeps the browser's list if it can't be saved", async () => {
    const gateway = withLocalWishLists({
      ...createDemoGateway(),
      saveJottings: () => Promise.reject(new Error('No connection')),
    })
    await expect(gateway.getJottings(2026, 'alex')).rejects.toThrow()
    expect(Object.keys(kept())).toContain('2026|alex')
  })
})
