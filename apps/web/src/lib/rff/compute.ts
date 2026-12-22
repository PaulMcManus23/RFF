// Preview-only rules engine. The authoritative version will live in the C# API
// (api/Rff.Domain); this mirrors it so the UI can be designed against real shapes.
import type { Coach, Match, Round, Season, Slot, TeamScoring } from './types'

export type ScoredSlot = Slot & {
  counts: boolean
  replacedBy?: number
  replaces?: number
}

const played = (s: Slot) => s.points !== null && !s.dnp

type ScoredLineup = { total: number; slots: ScoredSlot[] }
type LineupScorer = (slots: Slot[]) => ScoredLineup

/** Emergencies mode: starters score; an emergency replaces the first starter in its position (any, for EA) who did not play. */
const withEmergencies: LineupScorer = (slots) => {
  const out: ScoredSlot[] = slots.map((s) => ({ ...s, counts: false }))
  let total = 0
  for (const s of out)
    if (s.pos.length === 1 && played(s)) {
      s.counts = true
      total += s.points ?? 0
    }
  out.forEach((e, ei) => {
    if (e.pos.length !== 2 || !played(e)) return
    const idx = out.findIndex((s) => s.pos.length === 1 && (e.pos === 'EA' || s.pos === e.pos.slice(1)) && !played(s) && s.replacedBy === undefined)
    if (idx >= 0) {
      out[idx].replacedBy = ei
      e.replaces = idx
      e.counts = true
      total += e.points ?? 0
    }
  })
  return { total, slots: out }
}

/**
 * Best-scores mode: at each position the top N scores count, where N is the number of starters
 * there, from the starters plus that position's emergency. Ties go to the starter. An emergency for
 * any position (EA) has no pool to be best of, so it never counts here.
 */
const bestOf: LineupScorer = (slots) => {
  const out: ScoredSlot[] = slots.map((s) => ({ ...s, counts: false }))
  let total = 0
  const positions = [...new Set(out.filter((s) => s.pos.length === 1).map((s) => s.pos))]
  for (const pos of positions) {
    const seats = out.filter((s) => s.pos === pos).length
    const pool = out
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => (s.pos === pos || s.pos === `E${pos}`) && played(s))
      .sort((a, b) => (b.s.points ?? 0) - (a.s.points ?? 0) || a.s.pos.length - b.s.pos.length)
    for (const { s } of pool.slice(0, seats)) {
      s.counts = true
      total += s.points ?? 0
    }
    // For display: a counting emergency stands in for the starter that dropped out.
    out.forEach((e, ei) => {
      if (e.pos !== `E${pos}` || !e.counts) return
      const idx = out.findIndex((s) => s.pos === pos && !s.counts && s.replacedBy === undefined)
      if (idx >= 0) {
        out[idx].replacedBy = ei
        e.replaces = idx
      }
    })
  }
  return { total, slots: out }
}

const scorers: Record<TeamScoring, LineupScorer> = { emergencies: withEmergencies, 'best-of': bestOf }

/** Scores a named team under the season's team-scoring rule. */
export function scoreLineup(slots: Slot[], scoring: TeamScoring = 'emergencies'): ScoredLineup {
  return scorers[scoring](slots)
}

/** The coaches with a team in a match: one for a bye. */
export const coachesIn = (m: Match): string[] => (m.away === null ? [m.home] : [m.home, m.away])

export type MatchResult = {
  match: Match
  homeTotal: number
  awayTotal: number
  winner: string | null
  loser: string | null
  draw: boolean
  complete: boolean
}

/**
 * A match's result. Until its round is locked (`final`), a side with no score yet leaves it
 * incomplete; once an admin locks the round its scores are final, so it's over even at 0.
 */
export function matchResult(match: Match, scoring: TeamScoring = 'emergencies', final = false): MatchResult {
  const h = scoreLineup(match.homeLineup, scoring).total
  const a = scoreLineup(match.awayLineup, scoring).total
  // A bye has no away side: it's complete once its one team has a score, and nobody wins it.
  const bye = match.away === null
  const complete = final || (h > 0 && (bye || a > 0))
  const draw = complete && !bye && h === a
  const decided = complete && !bye && !draw
  return {
    match,
    homeTotal: h,
    awayTotal: a,
    complete,
    draw,
    winner: decided ? (h > a ? match.home : match.away) : null,
    loser: decided ? (h > a ? match.away : match.home) : null,
  }
}

/** Whether an admin has locked `round`, making its scores final. */
export const isFinal = (season: Season, round: Round) => season.lockedRounds.includes(round.round)

/** A match's result in `season`: final once an admin locks its round. */
export const resultOf = (season: Season, match: Match): MatchResult =>
  matchResult(
    match,
    season.settings.teamScoring,
    season.rounds.some((r) => isFinal(season, r) && r.matches.includes(match))
  )

export type LadderRow = {
  coach: Coach
  played: number
  won: number
  lost: number
  drawn: number
  byes: number
  pointsFor: number
  pointsAgainst: number
  ladderPoints: number
  average: number
  sow: number
  form: ('W' | 'L' | 'D' | 'B')[]
}

/** Highest score of each regular round, a bye included; ties share the prize. */
export function scoreOfTheWeek(
  round: Round,
  scoring: TeamScoring = 'emergencies',
  final = false
): { coach: string; score: number; share: number }[] {
  const scores = round.matches.flatMap((m) => {
    const r = matchResult(m, scoring, final)
    return r.complete
      ? [
          { coach: m.home, score: r.homeTotal },
          ...(m.away === null ? [] : [{ coach: m.away, score: r.awayTotal }]),
        ]
      : []
  })
  if (!scores.length) return []
  const top = Math.max(...scores.map((s) => s.score))
  const winners = scores.filter((s) => s.score === top)
  return winners.map((w) => ({ ...w, share: 1 / winners.length }))
}

export function ladder(season: Season): LadderRow[] {
  const { pointsWin, pointsDraw, pointsBye } = season.settings
  const rows = new Map<string, LadderRow>(
    season.coaches.map((c) => [
      c.id,
      {
        coach: c,
        played: 0,
        won: 0,
        lost: 0,
        drawn: 0,
        byes: 0,
        pointsFor: 0,
        pointsAgainst: 0,
        ladderPoints: 0,
        average: 0,
        sow: 0,
        form: [],
      },
    ])
  )
  for (const round of season.rounds.filter((r) => r.stage === 'regular')) {
    for (const m of round.matches) {
      const r = matchResult(m, season.settings.teamScoring, isFinal(season, round))
      if (!r.complete) continue
      const h = rows.get(m.home)!
      if (m.away === null) {
        // A bye counts as a game: its own ladder points, and the score goes to points for.
        h.played++
        h.byes++
        h.pointsFor += r.homeTotal
        h.form.push('B')
        continue
      }
      const a = rows.get(m.away)!
      h.played++
      a.played++
      h.pointsFor += r.homeTotal
      h.pointsAgainst += r.awayTotal
      a.pointsFor += r.awayTotal
      a.pointsAgainst += r.homeTotal
      if (r.draw) {
        h.drawn++
        a.drawn++
        h.form.push('D')
        a.form.push('D')
      } else {
        const w = rows.get(r.winner!)!
        const l = rows.get(r.loser!)!
        w.won++
        l.lost++
        w.form.push('W')
        l.form.push('L')
      }
    }
    for (const s of scoreOfTheWeek(round, season.settings.teamScoring, isFinal(season, round))) rows.get(s.coach)!.sow += s.share
  }
  for (const r of rows.values()) {
    r.ladderPoints = r.won * pointsWin + r.drawn * pointsDraw + r.byes * pointsBye
    r.average = r.played ? r.pointsFor / r.played : 0
  }
  return [...rows.values()].sort(
    (x, y) => y.ladderPoints - x.ladderPoints || y.pointsFor - x.pointsFor
  )
}

/** "Alex v Billie", or "Alex (bye)". */
export const matchLabel = (season: Season, m: Match) =>
  m.away === null ? `${coachName(season, m.home)} (bye)` : `${coachName(season, m.home)} v ${coachName(season, m.away)}`

export const coachName = (season: Season, id: string) =>
  season.coaches.find((c) => c.id === id)?.name ?? id

export const positionLabel: Record<string, string> = {
  F: 'Forward',
  M: 'Midfield',
  T: 'Tackler',
  R: 'Ruck',
  EF: 'Emergency forward',
  EM: 'Emergency midfield',
  ET: 'Emergency tackler',
  ER: 'Emergency ruck',
  EA: 'Emergency, any position',
}


