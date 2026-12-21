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

/** Emergencies mode: starters score; an emergency replaces the first starter in its position who did not play. */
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
    const idx = out.findIndex((s) => s.pos === e.pos.slice(1) && !played(s) && s.replacedBy === undefined)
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
 * there, from the starters plus that position's emergency. Ties go to the starter.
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

export type MatchResult = {
  match: Match
  homeTotal: number
  awayTotal: number
  winner: string | null
  loser: string | null
  draw: boolean
  complete: boolean
}

export function matchResult(match: Match, scoring: TeamScoring = 'emergencies'): MatchResult {
  const h = scoreLineup(match.homeLineup, scoring).total
  const a = scoreLineup(match.awayLineup, scoring).total
  const complete = h > 0 && a > 0
  const draw = complete && h === a
  return {
    match,
    homeTotal: h,
    awayTotal: a,
    complete,
    draw,
    winner: complete && !draw ? (h > a ? match.home : match.away) : null,
    loser: complete && !draw ? (h > a ? match.away : match.home) : null,
  }
}

export type LadderRow = {
  coach: Coach
  played: number
  won: number
  lost: number
  drawn: number
  pointsFor: number
  pointsAgainst: number
  ladderPoints: number
  average: number
  sow: number
  form: ('W' | 'L' | 'D')[]
}

/** Highest score of each regular round; ties share the prize. */
export function scoreOfTheWeek(round: Round, scoring: TeamScoring = 'emergencies'): { coach: string; score: number; share: number }[] {
  const scores = round.matches.flatMap((m) => {
    const r = matchResult(m, scoring)
    return r.complete
      ? [
          { coach: m.home, score: r.homeTotal },
          { coach: m.away, score: r.awayTotal },
        ]
      : []
  })
  if (!scores.length) return []
  const top = Math.max(...scores.map((s) => s.score))
  const winners = scores.filter((s) => s.score === top)
  return winners.map((w) => ({ ...w, share: 1 / winners.length }))
}

export function ladder(season: Season): LadderRow[] {
  const { pointsWin, pointsDraw } = season.settings
  const rows = new Map<string, LadderRow>(
    season.coaches.map((c) => [
      c.id,
      {
        coach: c,
        played: 0,
        won: 0,
        lost: 0,
        drawn: 0,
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
      const r = matchResult(m, season.settings.teamScoring)
      if (!r.complete) continue
      const h = rows.get(m.home)!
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
    for (const s of scoreOfTheWeek(round, season.settings.teamScoring)) rows.get(s.coach)!.sow += s.share
  }
  for (const r of rows.values()) {
    r.ladderPoints = r.won * pointsWin + r.drawn * pointsDraw
    r.average = r.played ? r.pointsFor / r.played : 0
  }
  return [...rows.values()].sort(
    (x, y) => y.ladderPoints - x.ladderPoints || y.pointsFor - x.pointsFor
  )
}

export type Placing = { first?: string; second?: string; third?: string }

/** Top-4 page playoff: wk1 1v2 & 3v4, prelim = loser(1v2) v winner(3v4), then GF. */
export function placings(season: Season): Placing {
  const gf = season.rounds.find((r) => r.stage === 'grand')
  const pf = season.rounds.find((r) => r.stage === 'prelim')
  const out: Placing = {}
  if (gf?.matches[0]) {
    const r = matchResult(gf.matches[0], season.settings.teamScoring)
    out.first = r.winner ?? undefined
    out.second = r.loser ?? undefined
  }
  if (pf?.matches[0]) out.third = matchResult(pf.matches[0], season.settings.teamScoring).loser ?? undefined
  return out
}

export type MoneyRow = {
  coach: Coach
  entry: number
  sowMoney: number
  prize: number
  winnings: number
  balance: number
}

export function money(season: Season): { rows: MoneyRow[]; pool: number; prizePool: number; prizes: number[] } {
  const { entryFee, sowAmount, prizeSplit } = season.settings
  const regularRounds = season.rounds.filter((r) => r.stage === 'regular').length
  const pool = season.coaches.length * entryFee
  const prizePool = pool - regularRounds * sowAmount
  const prizes = prizeSplit.map((p) => Math.round(prizePool * p))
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
}

export const scoringRule: Record<string, string> = {
  F: '6 per goal, 1 per behind',
  M: '1 per disposal',
  T: '4 per tackle',
  R: '1 per hit-out, 2 per mark',
}
