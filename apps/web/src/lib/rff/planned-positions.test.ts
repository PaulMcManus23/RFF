import { demoSetupSeason } from '@/test-fixtures/demo-draft'
import { describe, expect, it } from 'vitest'
import { planCoverage, planPosition } from './planned-positions'

describe('planned positions', () => {
  const season = demoSetupSeason()
  const [p] = season.players

  it('sets, changes and clears a position', () => {
    const forward = planPosition(season, [], { ...p, position: 'F' })
    expect(forward).toEqual([{ ...p, position: 'F' }])
    const ruck = planPosition(season, forward, { ...p, position: 'R' })
    expect(ruck).toEqual([{ ...p, position: 'R' }])
    expect(planPosition(season, ruck, { ...p, position: null })).toEqual([])
  })

  it('refuses players outside the pool and positions teams lack', () => {
    expect(() =>
      planPosition(season, [], { player: 'Nobody', club: null, position: 'F' })
    ).toThrow("Nobody isn't in this season's AFL lists.")
    expect(() => planPosition(season, [], { ...p, position: 'EA' })).toThrow(
      "Teams don't have that position"
    )
  })

  it('counts places filled against places in a team', () => {
    expect(planCoverage(season, ['F', 'F'])[0]).toEqual({
      position: 'F',
      planned: 2,
      needed: 3,
    })
  })
})
