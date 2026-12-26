// The draft: a snake draft over the season's AFL pool. Picks are the numbered entries on each
// coach's list ('1' is their first-round pick), so the board, whose turn it is and what's left
// all come from the lists. Pure: no I/O, no React. The API runs the same rules in C#.
import { ChangedError, CommandError, type CommandResult } from './command'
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

export type MakePick = {
  coachId: string
  player: PoolPlayer
  /**
   * Which pick it's for. A coach can have two in a row, so without it a pick made twice at once
   * would take their next one too.
   */
  overall?: number
}

/** The coach on the clock takes a player. The last pick ends the draft and starts the season. */
export function makePick(
  season: Season,
  { coachId, player, overall }: MakePick
): CommandResult {
  const { next, total } = draftState(season)
  if (season.status !== 'drafting' || !next)
    throw new CommandError("The draft isn't open.")
  if (next.coachId !== coachId)
    throw new CommandError(`It's ${coachName(season, next.coachId)}'s pick.`)
  if (overall !== undefined && overall !== next.overall)
    throw new ChangedError(
      `Someone else changed the draft: it's up to pick ${next.overall}, not ${overall}. Check it, then pick again.`
    )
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

/**
 * Admin: takes back the last pick (a misclick, or the wrong player). Reopens a just-finished draft.
 * `pick` is the one being taken back: if it isn't the last one any more, nothing is undone.
 */
export function undoPick(
  season: Season,
  pick?: Pick<DraftPick, 'overall' | 'player'>
): CommandResult {
  const last = undoablePick(season)
  if (pick && (last?.overall !== pick.overall || last.player !== pick.player))
    throw new ChangedError(
      `Pick ${pick.overall} isn't the last pick any more: someone else changed the draft. Check it, then try again.`
    )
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

/** What resetting the draft would clear, or why it can't be reset. */
export type DraftReset =
  | { ok: true; picks: number; changes: number; teams: number }
  | { ok: false; reason: string }

const named = (slots: { player: string }[]) => slots.some((s) => s.player)

/**
 * Whether the draft can start again. Not once any round has a score: by then the season is being
 * played (round 1 is scored first). Nor with no picks to clear.
 */
export function draftReset(season: Season): DraftReset {
  const scored = [...season.rounds]
    .sort((a, b) => a.round - b.round)
    .find((r) => r.matches.some((m) => [...m.homeLineup, ...m.awayLineup].some((s) => s.points !== null)))
  if (scored)
    return { ok: false, reason: `${scored.stage === 'regular' ? `Round ${scored.round}` : scored.name} has scores: the draft can't be reset once the season is being played.` }
  const entries = Object.values(season.lists).flat()
  const picks = entries.filter(isDraftPick).length
  // An open draft with no picks (every one undone) can still go back to setting up.
  if (!picks && season.status !== 'drafting') return { ok: false, reason: 'There are no draft picks to clear.' }
  const teams = season.rounds.reduce(
    (n, r) => n + r.matches.reduce((k, m) => k + (named(m.homeLineup) ? 1 : 0) + (named(m.awayLineup) ? 1 : 0), 0),
    0
  )
  return { ok: true, picks, changes: entries.length - picks, teams }
}

/**
 * Admin: starts the draft again. Clears every list (draft picks and any in-season changes) and
 * every named team, since they were picked from those lists, and puts the season back to setup.
 * The coaches, draft order, AFL lists and fixture stay.
 */
export function resetDraft(season: Season): CommandResult {
  const reset = draftReset(season)
  if (!reset.ok) throw new CommandError(reset.reason)
  const cleared = (slots: Season['rounds'][number]['matches'][number]['homeLineup']) => (named(slots) ? [] : slots)
  const extras = [
    reset.changes ? `${reset.changes} list change${reset.changes === 1 ? '' : 's'}` : '',
    reset.teams ? `${reset.teams} named team${reset.teams === 1 ? '' : 's'}` : '',
  ].filter(Boolean)
  return {
    season: {
      ...season,
      status: 'setup',
      lists: Object.fromEntries(Object.keys(season.lists).map((id) => [id, []])),
      rounds: reset.teams
        ? season.rounds.map((r) =>
            r.matches.some((m) => named(m.homeLineup) || named(m.awayLineup))
              ? { ...r, matches: r.matches.map((m) => ({ ...m, homeLineup: cleared(m.homeLineup), awayLineup: cleared(m.awayLineup) })) }
              : r
          )
        : season.rounds,
    },
    action: 'draft',
    detail: reset.picks
      ? `Draft reset: ${reset.picks} pick${reset.picks === 1 ? '' : 's'}${extras.length ? `, ${extras.join(' and ')}` : ''} cleared, back to setting up`
      : 'Draft reset: no picks made, back to setting up',
  }
}
