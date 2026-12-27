import { coachesIn } from './compute'
// Naming a team for a round (rule 2.6). A coach picks from their own active list; a coach who
// doesn't name a team plays the last team they named, which is also where picking starts.
// Mirrors api/src/Rff.Domain/Lineups; the API enforces the same rules.
import { CLUBS } from './afl-import'
import { hasBye } from './afl-rounds'
import { ChangedError, CommandError, type CommandResult } from './command'
import type { ListEntry, Round, Season, Slot } from './types'

export type Side = 'home' | 'away'

const key = (p: { player: string; club: string | null }) => `${p.player}|${p.club}`

/** Where a coach plays in a round, or null when they have no game. */
export function seatOf(round: Round, coachId: string): { match: number; side: Side } | null {
  const match = round.matches.findIndex((m) => m.home === coachId || m.away === coachId)
  if (match < 0) return null
  return { match, side: round.matches[match].home === coachId ? 'home' : 'away' }
}

export function lineupOf(round: Round, coachId: string): Slot[] | null {
  const seat = seatOf(round, coachId)
  if (!seat) return null
  const m = round.matches[seat.match]
  return seat.side === 'home' ? m.homeLineup : m.awayLineup
}

/** A team is named once any slot has a player. */
export const isNamed = (slots: Slot[] | null) => !!slots?.some((s) => s.player)

const blankTeam = (season: Season): Slot[] =>
  season.settings.slots.map((pos) => ({ pos, player: '', club: null, points: null }))

/** Players a coach may name for a round: on their list, not delisted, and (for changes) in from that round. */
export function eligiblePlayers(season: Season, coachId: string, round: number): ListEntry[] {
  return (season.lists[coachId] ?? []).filter((p) => !p.delisted && (p.fromRound ?? 0) <= round)
}

/** Teams lock at the round's lockout time (the AFL round's first bounce), if it has one. */
export const isPastLockout = (round: Round, now: Date) => !!round.locksAt && now.getTime() >= Date.parse(round.locksAt)

/** A round with any score in. */
export const hasScores = (r: Round) => r.matches.some((m) => [...m.homeLineup, ...m.awayLineup].some((s) => s.points !== null))

/** Teams can be named until the round's lockout time, until it's locked, or until its first score is in. */
export function isOpenForTeams(season: Season, round: number, now: Date) {
  const r = season.rounds.find((x) => x.round === round)
  return !!r && !isPastLockout(r, now) && whyClosed(season, r) === null
}

/**
 * Why no team can be named for a round, even by an admin's override: an admin locked it, or its
 * scores are in (naming a team clears them). Null when only the lockout time stands in the way.
 */
function whyClosed(season: Season, r: Round): string | null {
  if (season.lockedRounds.includes(r.round)) return `Teams for ${roundName(r)} can't change: the round is locked.`
  if (hasScores(r)) return `Teams for ${roundName(r)} can't change: its scores are in, and naming a team would clear them.`
  return null
}

/**
 * The rounds a coach's team can be named for, first first. A coach names theirs while a round is
 * open. An admin can also name one after its lockout (`override`), until the round is locked or
 * its scores go in: naming a team clears its scores, so a scored round is never offered.
 */
export function teamRounds(season: Season, coachId: string, now: Date, admin: boolean): { round: Round; override: boolean }[] {
  return [...season.rounds]
    .sort((a, b) => a.round - b.round)
    .filter((r) => seatOf(r, coachId) !== null && whyClosed(season, r) === null)
    .map((r) => ({ round: r, override: !isOpenForTeams(season, r.round, now) }))
    .filter((r) => admin || !r.override)
}

/**
 * The team a coach plays if they don't name one: their last named team, with scores cleared and
 * anyone no longer on their list left blank. Also where picking a new team starts. Players with an
 * AFL bye stay in it: they just don't play that round, and are back for the next.
 */
export function defaultLineup(season: Season, round: number, coachId: string): { slots: Slot[]; from: number | null } {
  const eligible = new Set(eligiblePlayers(season, coachId, round).map(key))
  const previous = [...season.rounds]
    .filter((r) => r.round < round)
    .sort((a, b) => b.round - a.round)
    .find((r) => isNamed(lineupOf(r, coachId)))
  if (!previous) return { slots: blankTeam(season), from: null }
  const last = lineupOf(previous, coachId)!
  return {
    from: previous.round,
    slots: season.settings.slots.map((pos, i) => {
      const s = last[i]
      return s && eligible.has(key(s)) ? { pos, player: s.player, club: s.club, points: null } : { pos, player: '', club: null, points: null }
    }),
  }
}

/** The team that plays: the one named, else the carried-over default. */
export function effectiveLineup(season: Season, round: Round, coachId: string): Slot[] {
  const named = lineupOf(round, coachId)
  return isNamed(named) ? named! : defaultLineup(season, round.round, coachId).slots
}

const setLineup = (season: Season, round: number, coachId: string, slots: Slot[]): Season => ({
  ...season,
  rounds: season.rounds.map((r) => {
    const seat = r.round === round ? seatOf(r, coachId) : null
    if (!seat) return r
    return {
      ...r,
      matches: r.matches.map((m, mi) =>
        mi !== seat.match ? m : seat.side === 'home' ? { ...m, homeLineup: slots } : { ...m, awayLineup: slots }
      ),
    }
  }),
})

/** Fills every unnamed team in a round with its default. Returns who was carried over. */
export function carryOverLineups(season: Season, round: number): { season: Season; coaches: string[] } {
  const r = season.rounds.find((x) => x.round === round)
  if (!r) return { season, coaches: [] }
  const coaches = r.matches.flatMap(coachesIn).filter((id) => !isNamed(lineupOf(r, id)))
  const carried = coaches.reduce((s, id) => setLineup(s, round, id, defaultLineup(season, round, id).slots), season)
  return { season: carried, coaches: coaches.filter((id) => isNamed(lineupOf(carried.rounds.find((x) => x.round === round)!, id))) }
}

export type LineupPick = { player: string; club: string | null }

export type SubmitLineup = {
  round: number
  coachId: string
  /** One pick per slot in the season's slot order; emergencies may be left blank. */
  picks: (LineupPick | null)[]
  /** Admins may name a team after the round has started (rulings). */
  override?: boolean
  /** The team as it was before this change (empty: none named). If it has changed since, nothing is saved. */
  was?: (LineupPick | null)[]
}

/** A team as player keys in slot order. Nothing when nobody is named. */
const teamKey = (team: (LineupPick | null)[]) => (team.some((p) => p?.player) ? team.map((p) => (p?.player ? key(p) : '')).join('/') : '')

/** `now` is when the team is sent: after the round's lockout only an admin's override gets in. */
export function submitLineup(season: Season, input: SubmitLineup, now: Date): CommandResult {
  const r = season.rounds.find((x) => x.round === input.round)
  if (!r) throw new CommandError('No such round.')
  if (!seatOf(r, input.coachId)) throw new CommandError(`${coachLabel(season, input.coachId)} has no game in ${roundName(r)}.`)
  if (!isOpenForTeams(season, input.round, now)) {
    // An admin's override gets past the lockout time, never into a locked or scored round.
    if (!input.override) throw new CommandError(`Teams for ${roundName(r)} are locked.`)
    const closed = whyClosed(season, r)
    if (closed) throw new CommandError(closed)
  }
  const slots = season.settings.slots
  if (input.picks.length !== slots.length) throw new CommandError(`A team has ${slots.length} slots.`)
  const eligible = new Set(eligiblePlayers(season, input.coachId, input.round).map(key))
  const seen = new Set<string>()
  const team: Slot[] = slots.map((pos, i) => {
    const pick = input.picks[i]
    if (!pick?.player) {
      if (pos.length === 1) throw new CommandError(`Pick a player for every starting position.`)
      return { pos, player: '', club: null, points: null }
    }
    const k = key(pick)
    if (!eligible.has(k)) throw new CommandError(`${pick.player} isn't on your list for ${roundName(r)}.`)
    if (hasBye(season, r, pick.club)) throw new CommandError(`${pick.player} can't play in ${roundName(r)}: ${CLUBS[pick.club!] ?? pick.club} have a bye.`)
    if (seen.has(k)) throw new CommandError(`${pick.player} is named twice.`)
    seen.add(k)
    return { pos, player: pick.player, club: pick.club, points: null }
  })
  const named = teamKey(lineupOf(r, input.coachId) ?? [])
  if (input.was && named !== teamKey(input.was) && named !== teamKey(input.picks))
    throw new ChangedError(`${coachLabel(season, input.coachId)}'s team for ${roundName(r)} was changed while you had it open. Save again to use yours.`)
  return {
    season: setLineup(season, input.round, input.coachId, team),
    action: 'lineup',
    detail: `${coachLabel(season, input.coachId)}: team named for ${roundName(r)}${input.override ? ' (admin override)' : ''}`,
  }
}

const roundName = (r: Round) => (r.stage === 'regular' ? `round ${r.round}` : r.name)
const coachLabel = (season: Season, id: string) => season.coaches.find((c) => c.id === id)?.name ?? id
