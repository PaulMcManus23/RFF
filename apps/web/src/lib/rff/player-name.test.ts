import { describe, expect, it } from 'vitest'
import { byLastName, lastName } from './player-name'

describe('player names', () => {
  it('takes everything after the first name, without middle initials', () => {
    expect(['Sam Example', 'Sam De Example', 'Sam Example Jr', 'Sam J. Example', 'Sam'].map(lastName)).toEqual([
      'Example',
      'De Example',
      'Example Jr',
      'Example',
      'Sam',
    ])
  })

  it('sorts by last name, then first, whatever the case', () => {
    const names = ['Alf Young', 'Zed Able', 'Cy van Dyke', 'Bo Able', 'Di Upton']
    expect(names.map((player) => ({ player })).sort(byLastName).map((p) => p.player)).toEqual([
      'Bo Able',
      'Zed Able',
      'Di Upton',
      'Cy van Dyke',
      'Alf Young',
    ])
  })
})
