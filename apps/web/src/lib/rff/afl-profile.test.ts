import { describe, expect, it } from 'vitest'
import { profileUrls } from './afl-profile'

describe('profile links', () => {
  const url = profileUrls({
    players: [
      { player: 'Max King', club: 'STK', aflId: 1 },
      { player: 'Max King', club: 'SYD', aflId: 2 },
      { player: 'Sam Lee', club: 'GCS', aflId: 3 },
      { player: 'Al Bee', club: 'GWS' },
    ],
  })

  it('goes by name and club', () => {
    expect(url({ player: 'Max King', club: 'SYD' })).toBe('https://www.afl.com.au/players/2')
  })

  it("finds a player named for a club they've since left, unless namesakes make it a guess", () => {
    expect(url({ player: 'Sam Lee', club: 'MEL' })).toBe('https://www.afl.com.au/players/3')
    expect(url({ player: 'Max King', club: 'MEL' })).toBeUndefined()
  })

  it('has no link without an id', () => {
    expect(url({ player: 'Al Bee', club: 'GWS' })).toBeUndefined()
    expect(url({ player: 'Nobody', club: null })).toBeUndefined()
  })
})
