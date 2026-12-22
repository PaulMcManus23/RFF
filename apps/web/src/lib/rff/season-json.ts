import type { Season } from './types'

/**
 * The API and the importer write seasons with nulls left out (C# `WhenWritingNull`), so a player
 * who didn't play arrives with no `points` at all. The types (and checks like `points !== null`)
 * expect null, so put the nulls back wherever a season enters the app.
 */
export function fromJson(season: Season): Season {
  return {
    ...season,
    rounds: season.rounds.map((round) => ({
      ...round,
      matches: round.matches.map((match) => ({
        ...match,
        away: match.away ?? null,
        homeLineup: match.homeLineup.map((s) => ({
          ...s,
          club: s.club ?? null,
          points: s.points ?? null,
        })),
        awayLineup: match.awayLineup.map((s) => ({
          ...s,
          club: s.club ?? null,
          points: s.points ?? null,
        })),
      })),
    })),
    lists: Object.fromEntries(
      Object.entries(season.lists).map(([coach, entries]) => [
        coach,
        entries.map((e) => ({ ...e, club: e.club ?? null })),
      ])
    ),
    players: season.players.map((p) => ({ ...p, club: p.club ?? null })),
    honourRoll: season.honourRoll.map((h) => ({
      ...h,
      runnerUp: h.runnerUp ?? null,
    })),
  }
}
