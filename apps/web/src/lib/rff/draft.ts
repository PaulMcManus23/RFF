// The draft: a snake draft over the season's AFL pool. Picks are the numbered entries on each
// coach's list ('1' is their first-round pick), so the board, whose turn it is and what's left
// all come from the lists. Pure: no I/O, no React. The API runs the same rules in C#.
import { CommandError, type CommandResult } from './command'
import { playerKey, takenPlayers, type PoolPlayer } from './list-rules'
import type { Coach, ListEntry, Season } from './types'

/** One place in the draft: the overall pick number, its round and the coach who makes it. */
export type DraftSlot = { overall: number; round: number; coachId: string }

export type DraftPick = DraftSlot & { player: string; club: string | null }

export type DraftState = {
  /** Coaches in first-round order. */
  order: Coach[]
  rounds: number
  total: number
  picks: DraftPick[]
  /** The pick on the clock, or null once the draft is done. */
  next: DraftSlot | null
}

const isDraftPick = (e: ListEntry) => !e.change && /^\d+$/.test(e.pick)

export const draftOrder = (season: Season) =>
  [...season.coaches].sort((a, b) => a.draftPosition - b.draftPosition)

/** Snake order: round 1 runs first to last, round 2 last to first, and so on. */
export function draftSlot(season: Season, overall: number): DraftSlot {
  const order = draftOrder(season)
  const n = order.length
  const round = Math.ceil(overall / n)
  const inRound = overall - (round - 1) * n
  const index = round % 2 === 1 ? inRound - 1 : n - inRound
  return { overall, round, coachId: order[index].id }
}

/** The overall pick number a coach's pick in a round was. */
export function overallPick(
  season: Season,
  coachId: string,
  round: number
): number {
  const order = draftOrder(season)
  const n = order.length
  const position = order.findIndex((c) => c.id === coachId) + 1
  return (round - 1) * n + (round % 2 === 1 ? position : n - position + 1)
}

export function draftState(season: Season): DraftState {
  const order = draftOrder(season)
  const rounds = season.settings.draftRounds
  const total = rounds * order.length
  const picks = order
    .flatMap((c) =>
      (season.lists[c.id] ?? []).filter(isDraftPick).map((e) => {
        const round = Number(e.pick)
        return {
          overall: overallPick(season, c.id, round),
          round,
          coachId: c.id,
          player: e.player,
          club: e.club,
        }
      })
    )
    .sort((a, b) => a.overall - b.overall)
  const next =
    season.status === 'drafting' && picks.length < total
      ? draftSlot(season, picks.length + 1)
      : null
  return { order, rounds, total, picks, next }
}

const coachName = (s: Season, id: string) =>
  s.coaches.find((c) => c.id === id)?.name ?? id

/** Admin: opens the draft. Coaches and the draft order are fixed from here on. */
export function openDraft(season: Season): CommandResult {
  if (season.status !== 'setup')
    throw new CommandError(
      'The draft can only open while the season is being set up.'
    )
  if (season.coaches.length < 2)
    throw new CommandError('A draft needs at least two coaches.')
  if (!season.players.length)
    throw new CommandError('Import the AFL lists before the draft.')
  if (Object.values(season.lists).some((l) => l.length))
    throw new CommandError(
      'Lists already have players. Clear them before the draft.'
    )
  const opened = { ...season, status: 'drafting' as const }
  const first = draftSlot(opened, 1)
  return {
    season: opened,
    action: 'draft',
    detail: `${season.season} draft opened. ${coachName(season, first.coachId)} picks first.`,
  }
}

export type MakePick = { coachId: string; player: PoolPlayer }

/** The coach on the clock takes a player. The last pick ends the draft and starts the season. */
export function makePick(
  season: Season,
  { coachId, player }: MakePick
): CommandResult {
  const { next, total } = draftState(season)
  if (season.status !== 'drafting' || !next)
    throw new CommandError("The draft isn't open.")
  if (next.coachId !== coachId)
    throw new CommandError(`It's ${coachName(season, next.coachId)}'s pick.`)
  const key = playerKey(player)
  const pooled = season.players.find((p) => playerKey(p) === key)
  if (!pooled)
    throw new CommandError(`${player.player} isn't in this season's AFL lists.`)
  const taken = takenPlayers(season).get(key)
  if (taken)
    throw new CommandError(
      `${player.player} is already on ${coachName(season, taken.coachId)}'s list.`
    )

  const entry: ListEntry = {
    pick: String(next.round),
    player: pooled.player,
    club: pooled.club,
    change: false,
  }
  const done = next.overall === total
  return {
    season: {
      ...season,
      status: done ? 'in-season' : 'drafting',
      lists: {
        ...season.lists,
        [coachId]: [...(season.lists[coachId] ?? []), entry],
      },
    },
    action: 'draft',
    detail:
      `Pick ${next.overall} (round ${next.round}): ${coachName(season, coachId)} took ${pooled.player} (${pooled.club})` +
      (done ? '. The draft is complete.' : ''),
  }
}

/** Whether the season has started being played: lineups named or list changes made. */
const playStarted = (season: Season) =>
  Object.values(season.lists).some((l) => l.some((e) => e.change)) ||
  season.rounds.some((r) =>
    r.matches.some((m) => m.homeLineup.length || m.awayLineup.length)
  )

/** The pick an undo would take back: the last one, while drafting or just after the last pick. */
export function undoablePick(season: Season): DraftPick | null {
  const justFinished = season.status === 'in-season' && !playStarted(season)
  if (season.status !== 'drafting' && !justFinished) return null
  return (
    draftState({ ...season, status: 'drafting' }).picks.slice(-1)[0] ?? null
  )
}

/** Admin: takes back the last pick (a misclick, or the wrong player). Reopens a just-finished draft. */
export function undoPick(season: Season): CommandResult {
  const last = undoablePick(season)
  if (!last)
    throw new CommandError(
      season.status === 'drafting'
        ? 'No picks have been made yet.'
        : "The draft isn't open."
    )
  return {
    season: {
      ...season,
      status: 'drafting',
      lists: {
        ...season.lists,
        [last.coachId]: season.lists[last.coachId].filter(
          (e) => !(isDraftPick(e) && Number(e.pick) === last.round)
        ),
      },
    },
    action: 'draft',
    detail: `Pick ${last.overall} undone: ${last.player} is back in the pool`,
  }
}
