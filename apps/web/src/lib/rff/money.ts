// Entry fees, score-of-the-week money and prizes. Mirrors api/src/Rff.Domain/Scoring/Money.cs.
import { ladder } from './compute'
import { placings } from './finals'
import type { Coach, Season } from './types'

export type MoneyRow = {
  coach: Coach
  entry: number
  sowMoney: number
  prize: number
  winnings: number
  balance: number
}

/**
 * A place's prize: its share of the prize pool, to the nearest dollar, halves away from zero like
 * C#'s decimal Math.Round. Worked in whole cents and hundredths of a percent, so 90 × 35% is 31.5 and
 * rounds to 32 (in floating point it's 31.499999… and would round to 31).
 */
export function prizeFor(prizePool: number, share: number): number {
  const product = Math.round(prizePool * 100) * Math.round(share * 10000)
  const dollars = Math.floor((Math.abs(product) + 500_000) / 1_000_000)
  return product < 0 ? -dollars : dollars
}

export function money(season: Season): { rows: MoneyRow[]; pool: number; prizePool: number; prizes: number[] } {
  const { entryFee, sowAmount, prizeSplit } = season.settings
  const regularRounds = season.rounds.filter((r) => r.stage === 'regular').length
  const pool = season.coaches.length * entryFee
  const prizePool = pool - regularRounds * sowAmount
  const prizes = prizeSplit.map((p) => prizeFor(prizePool, p))
  const place = placings(season)
  const lad = ladder(season)
  const rows = season.coaches.map((c) => {
    const sowMoney = (lad.find((l) => l.coach.id === c.id)?.sow ?? 0) * sowAmount
    const prize =
      c.id === place.first ? prizes[0] : c.id === place.second ? prizes[1] : c.id === place.third ? prizes[2] : 0
    return {
      coach: c,
      entry: entryFee,
      sowMoney,
      prize,
      winnings: sowMoney + prize,
      balance: c.owed - entryFee + sowMoney + prize,
    }
  })
  rows.sort((a, b) => b.winnings - a.winnings)
  return { rows, pool, prizePool, prizes }
}
