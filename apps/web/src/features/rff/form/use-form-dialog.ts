import { useState } from 'react'
import { usePlayerSeason } from '@/lib/league/hooks'
import { POSITIONS } from '@/lib/rff/player-form'
import { countedStats, statLabels, statPointsFor } from '@/lib/rff/stat-scoring'
import type { Position, StatLine } from '@/lib/rff/types'
import { countOf } from '../format'
import { positionNames, type PlayerFormDialogInfo } from './use-player-form'

/** A player's season: points a game and rank at each position, and a bar for each round at the chosen one. */
export function useFormDialog({
  season,
  player,
  aflId,
  figures,
  ranks,
  startAt,
}: PlayerFormDialogInfo) {
  const { data, error } = usePlayerSeason(season.season, aflId)
  const rankAt = (pos: Position) => ranks.rank[pos].get(aflId)
  // Opens on the position being sorted by, or the one they rank best at.
  const best = [...POSITIONS].sort(
    (a, b) =>
      (rankAt(a) ?? Infinity) - (rankAt(b) ?? Infinity) ||
      figures.average[b] - figures.average[a]
  )[0]
  const [pos, setPos] = useState<Position>(startAt ?? best)
  const [picked, setPicked] = useState<number | null>(null)

  const statsText = (stats: StatLine) =>
    countedStats(season.settings, pos)
      .map((s) => countOf(stats[s] ?? 0, statLabels[s].one, statLabels[s].many))
      .join(', ')
  const rounds = (data?.rounds ?? []).map(({ round, stats }, i) => ({
    // A round can come up twice, so go by place.
    key: i,
    round,
    stats,
    name: round === 0 ? 'Opening Round' : `Round ${round}`,
    points: stats ? statPointsFor(season.settings, pos, stats) : null,
  }))
  const top = Math.max(1, ...rounds.map((r) => r.points ?? 0))
  const describe = (r: (typeof rounds)[number]) =>
    r.stats
      ? `${r.name}: ${countOf(r.points!, 'point')} (${statsText(r.stats)})`
      : `${r.name}: didn't play`
  // The best game until a round is picked.
  const shown =
    rounds.find((r) => r.key === picked) ?? rounds.find((r) => r.points === top)

  const before = figures.before
  const changeAt = (p: Position) => {
    if (!data || !before) return null
    const change = (figures.average[p] - before.average[p]).toFixed(1)
    return Number(change) === 0
      ? `Same as ${data.year - 1}`
      : `${Number(change) > 0 ? '+' : '−'}${change.replace('-', '')} on ${data.year - 1}`
  }

  return {
    title: player.player,
    club: player.club,
    description: data
      ? `${data.year}: ${countOf(figures.games, 'game')}${before ? `, ${before.games} in ${data.year - 1}` : ''}. Points a game at each position.`
      : 'Points a game at each position.',
    tiles: POSITIONS.map((p) => {
      const rank = rankAt(p)
      return {
        pos: p,
        name: positionNames[p],
        average: figures.average[p].toFixed(1),
        rank: rank ? `#${rank} of ${ranks.of}` : 'Unranked',
        change: changeAt(p),
        on: p === pos,
        choose: () => setPos(p),
      }
    }),
    error: error ? "Couldn't load their rounds." : null,
    chart: data && {
      title: `${positionNames[pos]} points, by AFL round`,
      average: {
        label: `Average ${figures.average[pos].toFixed(1)}`,
        height: `${(Math.max(0, figures.average[pos]) / top) * 100}%`,
      },
      bars: rounds.map((r) => ({
        key: r.key,
        axis: r.round === 0 ? 'OR' : String(r.round),
        height: `${(Math.max(0, r.points ?? 0) / top) * 100}%`,
        played: r.points !== null,
        on: r.key === shown?.key,
        label: describe(r),
        pick: () => setPicked(r.key),
      })),
      readout: shown ? describe(shown) : 'Pick a round to see it.',
    },
  }
}
