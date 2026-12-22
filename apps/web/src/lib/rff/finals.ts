// Finals series (strategies): who plays each finals week, and who finished where.
// Mirrors api/src/Rff.Domain/Finals/Finals.cs.
import { CommandError } from './command'
import { ladder, matchResult } from './compute'
import type { Match, Season, SeasonSettings, Stage } from './types'

export type Pairing = { home: string; away: string }
export type Placing = { first?: string; second?: string; third?: string }

export type FinalsFormat = {
  /** The finals weeks in order. */
  stages: Stage[]
  /** Who plays in a finals week, from the ladder and earlier finals. Throws if an earlier final has no result. */
  pairings: (season: Season, stage: Stage) => Pairing[]
  placings: (season: Season) => Placing
}

const finalOf = (season: Season, stage: Stage): Match | undefined => season.rounds.find((r) => r.stage === stage)?.matches[0]

/** Who won a final, applying the season's drawn-final rule. Undefined until both sides have a score. */
export function winnerOf(season: Season, match: Match): string | undefined {
  const r = matchResult(match, season.settings.teamScoring)
  if (!r.complete) return undefined
  if (!r.draw) return r.winner!
  const table = ladder(season)
  const home = table.findIndex((x) => x.coach.id === match.home)
  const away = table.findIndex((x) => x.coach.id === match.away)
  if (season.settings.drawnFinal === 'points-for' && table[home].pointsFor !== table[away].pointsFor)
    return table[home].pointsFor > table[away].pointsFor ? match.home : (match.away ?? undefined)
  return home < away ? match.home : (match.away ?? undefined)
}

export function loserOf(season: Season, match: Match): string | undefined {
  const w = winnerOf(season, match)
  return w === undefined ? undefined : w === match.home ? (match.away ?? undefined) : match.home
}

const stageNames: Record<Stage, string> = {
  regular: 'Regular season',
  finals1: 'Week 1',
  finals2: 'Week 2',
  prelim: 'Preliminary final',
  grand: 'Grand final',
}

const played = (season: Season, stage: Stage, matches: number): Match[] => {
  const round = season.rounds.find((r) => r.stage === stage)
  if (!round || round.matches.length < matches) throw new CommandError(`The ${stageNames[stage].toLowerCase()} hasn't been played yet.`)
  return round.matches
}

const decided = (coach: string | undefined) => {
  if (coach === undefined) throw new CommandError('An earlier final has no result yet.')
  return coach
}

/** Top 4 page playoff. Week 1: 1v2 and 3v4. Prelim: loser of 1v2 v winner of 3v4. Grand final: winner of 1v2 v winner of the prelim. */
const top4: FinalsFormat = {
  stages: ['finals1', 'prelim', 'grand'],
  pairings: (season, stage) => {
    switch (stage) {
      case 'finals1': {
        const top = ladder(season).slice(0, 4).map((r) => r.coach.id)
        if (top.length < 4) throw new CommandError('A top 4 finals series needs at least four coaches.')
        return [
          { home: top[0], away: top[1] },
          { home: top[2], away: top[3] },
        ]
      }
      case 'prelim': {
        const week1 = played(season, 'finals1', 2)
        return [{ home: decided(loserOf(season, week1[0])), away: decided(winnerOf(season, week1[1])) }]
      }
      case 'grand': {
        const first = played(season, 'finals1', 2)[0]
        const prelim = played(season, 'prelim', 1)[0]
        return [{ home: decided(winnerOf(season, first)), away: decided(winnerOf(season, prelim)) }]
      }
      default:
        throw new CommandError(`${stageNames[stage]} isn't part of a top 4 finals series.`)
    }
  },
  placings: (season) => {
    const grand = finalOf(season, 'grand')
    const prelim = finalOf(season, 'prelim')
    return {
      first: grand && winnerOf(season, grand),
      second: grand && loserOf(season, grand),
      third: prelim && loserOf(season, prelim),
    }
  },
}

/**
 * Top 5 (McIntyre final five), as played in 2024. Week 1: 2v3 and 4v5, 1st has the week off.
 * Week 2: 1st against the winner of 2v3 (winner straight to the grand final), and the loser of
 * 2v3 against the winner of 4v5. Prelim: loser of 1st's game against the winner of the other.
 * Grand final: winner of 1st's game against the prelim winner.
 */
const top5: FinalsFormat = {
  stages: ['finals1', 'finals2', 'prelim', 'grand'],
  pairings: (season, stage) => {
    const top = () => {
      const ids = ladder(season).slice(0, 5).map((r) => r.coach.id)
      if (ids.length < 5) throw new CommandError('A top 5 finals series needs at least five coaches.')
      return ids
    }
    switch (stage) {
      case 'finals1': {
        const t = top()
        return [
          { home: t[1], away: t[2] },
          { home: t[3], away: t[4] },
        ]
      }
      case 'finals2': {
        const week1 = played(season, 'finals1', 2)
        return [
          { home: top()[0], away: decided(winnerOf(season, week1[0])) },
          { home: decided(loserOf(season, week1[0])), away: decided(winnerOf(season, week1[1])) },
        ]
      }
      case 'prelim': {
        const week2 = played(season, 'finals2', 2)
        return [{ home: decided(loserOf(season, week2[0])), away: decided(winnerOf(season, week2[1])) }]
      }
      case 'grand': {
        const first = played(season, 'finals2', 2)[0]
        const prelim = played(season, 'prelim', 1)[0]
        return [{ home: decided(winnerOf(season, first)), away: decided(winnerOf(season, prelim)) }]
      }
      default:
        throw new CommandError(`${stageNames[stage]} isn't part of a top 5 finals series.`)
    }
  },
  // The grand final decides 1st and 2nd; the prelim loser is 3rd.
  placings: (season) => top4.placings(season),
}

const formats: Partial<Record<SeasonSettings['finalsFormat'], FinalsFormat>> = { top4, top5 }

export function finalsFormat(format: SeasonSettings['finalsFormat']): FinalsFormat {
  const f = formats[format]
  if (!f) throw new CommandError(`The ${format} finals format isn't available yet.`)
  return f
}

/** Who finished first, second and third. Nothing until the finals are played. */
export function placings(season: Season): Placing {
  const f = formats[season.settings.finalsFormat]
  return f ? f.placings(season) : {}
}

/** How many coaches make the finals in each format. */
export const qualifiers: Record<SeasonSettings['finalsFormat'], number> = { top4: 4, top5: 5, top6: 6 }
