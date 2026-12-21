import { ladder, matchResult, scoreOfTheWeek } from '@/lib/rff/compute'
import { placings } from '@/lib/rff/finals'
import { statusLabels } from '@/lib/rff/labels'
import { useSeason } from '@/lib/league/hooks'

const fmt = (n: number) => n.toLocaleString('en-AU')
/** SOW wins are shared on a tie, so a count can be a fraction (4⅓ shows as 4.33). */
const sowCount = (n: number) => n.toLocaleString('en-AU', { maximumFractionDigits: 2 })

/** Ladder page: standings, headline stats and the latest round's results. */
export function useLadderPage() {
  const { data: season, isLoading, error } = useSeason()
  if (!season) return { state: 'loading' as const, isLoading, error }

  const regular = season.rounds.filter((r) => r.stage === 'regular')
  const lastRegular = regular[regular.length - 1]
  if (!lastRegular)
    return {
      state: 'not-started' as const,
      description: `Season ${season.season} · ${statusLabels[season.status].toLowerCase()}`,
      message: `The ${season.season} ladder starts after round 1.`,
    }

  const rows = ladder(season)
  const place = placings(season)
  const name = (id?: string) => season.coaches.find((c) => c.id === id)?.name ?? '—'
  const allScores = regular.flatMap((r) =>
    r.matches.flatMap((m) => {
      const x = matchResult(m, season.settings.teamScoring)
      return [
        { coach: m.home, score: x.homeTotal, round: r.round },
        { coach: m.away, score: x.awayTotal, round: r.round },
      ]
    })
  )
  const best = allScores.reduce((a, b) => (b.score > a.score ? b : a))
  const sowLeader = [...rows].sort((a, b) => b.sow - a.sow)[0]
  const last = season.rounds[season.rounds.length - 1]
  const top = rows[0]

  return {
    state: 'ready' as const,
    season,
    description: `Season ${season.season} · after round ${lastRegular.round} · top 4 make the finals`,
    stats: {
      premiers: { value: name(place.first), detail: `Beat ${name(place.second)} in the ${last.name}` },
      minor: {
        value: top.coach.name,
        detail: `${top.ladderPoints} pts · ${top.won}–${top.lost}${top.drawn ? `–${top.drawn}` : ''}`,
      },
      highest: { value: best.score, detail: `${name(best.coach)}, round ${best.round}` },
      sow: {
        value: sowCount(sowLeader.sow),
        detail: rows.filter((r) => r.sow === sowLeader.sow).map((r) => r.coach.name).join(', '),
      },
    },
    rows: rows.map((r, i) => ({
      ...r,
      position: i + 1,
      record: `${r.won}–${r.lost}–${r.drawn}`,
      pointsForLabel: fmt(r.pointsFor),
      averageLabel: r.average.toFixed(1),
      sowLabel: sowCount(r.sow),
      lastFive: r.form.slice(-5),
      cutLine: i === 3,
    })),
    chart: rows.map((r) => ({ name: r.coach.name, avg: Math.round(r.average * 10) / 10 })),
    latest: {
      heading: `Round ${lastRegular.round} results`,
      round: lastRegular.round,
      matches: lastRegular.matches,
      sow: scoreOfTheWeek(lastRegular, season.settings.teamScoring).map((s) => s.coach),
    },
  }
}
