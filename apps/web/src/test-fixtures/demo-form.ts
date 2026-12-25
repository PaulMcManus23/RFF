// Made-up player stats for the demo's AFL pool, worked out from each player's id so they never change.
import type { PlayerForm, PlayerSeason } from '@/lib/rff/player-form'
import type { PlayerGame } from '@/lib/rff/player-stats'
import type { PoolPlayer, StatLine } from '@/lib/rff/types'

const ROUNDS = Array.from({ length: 21 }, (_, i) => i + 1)

/** A steady number from 0 to 1 for a player and round. */
function chance(aflId: number, n: number) {
  const x = Math.sin(aflId * 12.9898 + n * 78.233) * 43758.5453
  return x - Math.floor(x)
}

/** A round's stats, leaning to one position by id. Every 23rd player hasn't played, and some miss games. */
function statsOf(aflId: number, round: number): Required<StatLine> | undefined {
  if (aflId % 23 === 0 || chance(aflId, round) < (aflId % 7 === 0 ? 0.7 : 0.15)) return undefined
  const skill = 0.5 + chance(aflId, 0)
  const some = (max: number, n: number) => Math.round(max * skill * chance(aflId, round * 10 + n))
  const role = aflId % 4
  return {
    goals: some(role === 0 ? 4 : 1, 1),
    behinds: some(role === 0 ? 3 : 1, 2),
    disposals: 8 + some(role === 1 ? 30 : 12, 3),
    tackles: some(role === 2 ? 11 : 4, 4),
    hitouts: role === 3 ? some(45, 5) : 0,
    marks: some(8, 6),
  }
}

const sum = (lines: StatLine[]) => {
  const total: StatLine = {}
  for (const line of lines)
    for (const [stat, n] of Object.entries(line)) total[stat as keyof StatLine] = (total[stat as keyof StatLine] ?? 0) + n
  return total
}

export function demoForm(year: number, pool: PoolPlayer[]): PlayerForm {
  const players = pool.flatMap(({ aflId }) => {
    const games = aflId === undefined ? [] : ROUNDS.flatMap((r) => statsOf(aflId, r) ?? [])
    if (aflId === undefined || !games.length) return []
    const recent = games.slice(-5)
    const before = ROUNDS.flatMap((r) => statsOf(aflId, r + 100) ?? [])
    return [{ aflId, games: games.length, total: sum(games), recentGames: recent.length, recent: sum(recent), ...(before.length && { before: { games: before.length, total: sum(before) } }) }]
  })
  return { year, rounds: ROUNDS.length, players }
}

export const demoPlayerSeason = (year: number, aflId: number): PlayerSeason => ({
  year,
  rounds: ROUNDS.map((round) => ({ round, stats: statsOf(aflId, round) })),
})

/** Two clubs still to play in round 21. */
const STILL_TO_PLAY = ['WBD', 'WCE']

export const demoRoundGames = (round: number, pool: PoolPlayer[]): PlayerGame[] =>
  pool.flatMap(({ aflId, player, club }) => {
    if (aflId === undefined || !club || (round === 21 && STILL_TO_PLAY.includes(club))) return []
    const stats = statsOf(aflId, round)
    return stats ? [{ ...stats, matchId: `M${round}`, aflId, player, club }] : []
  })
