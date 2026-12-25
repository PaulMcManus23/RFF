import { demoSetupSeason } from '@/test-fixtures/demo-draft'
import { describe, expect, it } from 'vitest'
import { positionCover } from './position-cover'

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
