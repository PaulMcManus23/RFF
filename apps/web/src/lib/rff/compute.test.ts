import { describe, expect, it } from 'vitest'
import { scoreLineup } from './compute'
import type { Slot, SlotCode } from './types'

const team = (pts: (number | null)[]): Slot[] =>
  (['F', 'F', 'F', 'M', 'M', 'M', 'T', 'R', 'EF', 'EM', 'ET', 'ER'] as SlotCode[]).map((pos, i) => ({
    pos, player: `P${i}`, club: 'COL', points: pts[i],
  }))

describe('team scoring', () => {
  // Forwards 10, 20, 5 and emergency forward 30; everyone else 10.
  const lineup = team([10, 20, 5, 10, 10, 10, 10, 10, 30, 0, 0, 0])

  it('emergencies mode ignores an emergency when every starter played', () => {
    expect(scoreLineup(lineup, 'emergencies').total).toBe(35 + 30 + 10 + 10)
  })

  it('best-of mode counts the top three forwards, emergency included', () => {
    const scored = scoreLineup(lineup, 'best-of')
    expect(scored.total).toBe(60 + 30 + 10 + 10)
    expect(scored.slots[8]).toMatchObject({ counts: true, replaces: 2 })
    expect(scored.slots[2].counts).toBe(false)
  })

  it('both modes bring an emergency in for a starter who did not play', () => {
    const missing = team([10, 20, null, 10, 10, 10, 10, 10, 4, 0, 0, 0])
    expect(scoreLineup(missing, 'emergencies').total).toBe(34 + 30 + 20)
    expect(scoreLineup(missing, 'best-of').total).toBe(34 + 30 + 20)
  })

  it('a did-not-play ruling stops a recorded score counting', () => {
    const ruled = team([10, 20, 5, 10, 10, 10, 10, 10, 30, 0, 0, 0])
    ruled[0].dnp = true
    expect(scoreLineup(ruled, 'best-of').total).toBe(55 + 30 + 20)
  })
})
