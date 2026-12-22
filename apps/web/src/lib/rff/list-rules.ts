// List rules: draft picks plus a limited number of in-season changes. A change delists one of
// the coach's players (they're "dead" for the season) and adds a player nobody else holds.
// Mirrors the planned C# domain; the API will enforce the same rules.
import { CommandError, type CommandResult } from './command'
import type { ListEntry, Season } from './types'

export type PoolPlayer = { player: string; club: string | null }

export const playerKey = (p: PoolPlayer) => `${p.player}|${p.club}`

/** Every player on any coach's list, delisted ones included: none of them can be picked up. */
export function takenPlayers(season: Season): Map<string, { coachId: string; entry: ListEntry }> {
  const taken = new Map<string, { coachId: string; entry: ListEntry }>()
  for (const [coachId, list] of Object.entries(season.lists))
    for (const entry of list) taken.set(playerKey(entry), { coachId, entry })
  return taken
}

/** Players in this season's AFL pool who are on no list and have not been delisted. */
export function availablePlayers(season: Season): PoolPlayer[] {
  const taken = takenPlayers(season)
  return season.players.filter((p) => !taken.has(playerKey(p)))
}

export const activeList = (list: ListEntry[]) => list.filter((p) => !p.delisted)
export const changesUsed = (list: ListEntry[]) => list.filter((p) => p.change).length
export const changesLeft = (season: Season, coachId: string) =>
  Math.max(0, season.settings.changesAllowed - changesUsed(season.lists[coachId] ?? []))

/** First regular-season round that has no scores yet; changes count from there. */
export function nextRound(season: Season): number {
  const regular = season.rounds.filter((r) => r.stage === 'regular')
  const played = regular.filter((r) =>
    r.matches.some((m) => [...m.homeLineup, ...m.awayLineup].some((s) => s.points !== null))
  )
  return (played.slice(-1)[0]?.round ?? 0) + 1
}

export type ListChange = {
  coachId: string
  /** pick label of the player going out */
  outPick: string
  incoming: PoolPlayer
  fromRound: number
  /** Admins may go past the season's change limit (rulings). */
  override?: boolean
}

export class ListChangeError extends CommandError {}

/** Returns the season with the change applied, or throws ListChangeError. */
export function applyListChange(season: Season, change: ListChange): CommandResult {
  const list = season.lists[change.coachId]
  if (!list) throw new ListChangeError('That coach has no list this season.')
  const out = list.find((p) => p.pick === change.outPick)
  if (!out) throw new ListChangeError('That player is not on the list.')
  if (out.delisted) throw new ListChangeError(`${out.player} is already delisted.`)
  if (change.fromRound < 1 || (season.rounds.length > 0 && !season.rounds.some((r) => r.round === change.fromRound)))
    throw new ListChangeError(`${season.season} has no round ${change.fromRound}.`)
  if (!change.override && changesLeft(season, change.coachId) === 0)
    throw new ListChangeError(`All ${season.settings.changesAllowed} changes have been used.`)
  const inKey = playerKey(change.incoming)
  if (!season.players.some((p) => playerKey(p) === inKey))
    throw new ListChangeError(`${change.incoming.player} is not in this season's AFL lists.`)
  if (takenPlayers(season).has(inKey))
    throw new ListChangeError(`${change.incoming.player} is already taken or delisted.`)

  const label = `D${changesUsed(list) + 1}`
  const added: ListEntry = {
    pick: label,
    player: change.incoming.player,
    club: change.incoming.club,
    change: true,
    replaces: out.player,
    fromRound: change.fromRound,
  }
  return {
    season: {
      ...season,
      lists: {
        ...season.lists,
        [change.coachId]: [...list.map((p) => (p === out ? { ...p, delisted: true } : p)), added],
      },
    },
    action: 'list-change',
    detail: `${coachLabel(season, change.coachId)}: ${out.player} delisted, ${added.player} in as ${label} from round ${change.fromRound}${change.override ? ' (admin override)' : ''}`,
  }
}

const coachLabel = (season: Season, id: string) => season.coaches.find((c) => c.id === id)?.name ?? id

/** What a coach's list looks like right now: used by the lists and my-team screens. */
export function listSummary(season: Season, coachId: string) {
  const entries = season.lists[coachId] ?? []
  const used = changesUsed(entries)
  const allowed = season.settings.changesAllowed
  return {
    entries,
    active: entries.filter((p) => !p.delisted).length,
    changes: entries.filter((p) => p.change),
    used,
    allowed,
    left: Math.max(0, allowed - used),
  }
}
