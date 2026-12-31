// Pure season commands: each takes a season and returns the changed season plus what to log.
// No I/O and no React. The gateway stamps who and when; the API runs the same commands in C#.
import { ChangedError, CommandError, type CommandResult } from './command'
import { carryOverLineups } from './lineup-rules'
import { mergeSettings, placeScoreEdits } from './merges'
import { type LeaguePerson, requireNewName, takenIds, uniqueId } from './people'
import { isUnderWay } from './seasons'
import { sameScoring, scoreEntries, scoringFixed, STANDARD_STAT_POINTS } from './stat-scoring'
import type { Coach, Season, SeasonSettings, SeasonStatus, Slot, StatLine } from './types'

export { CommandError, type CommandResult } from './command'

/** Rules a brand-new league starts with (the 2026 rules, with stats entered). */
export const defaultSettings: SeasonSettings = {
  entryFee: 125,
  sowAmount: 10,
  prizeSplit: [0.6, 0.3, 0.1],
  pointsWin: 4,
  pointsDraw: 2,
  pointsBye: 4,
  finalsFormat: 'top4',
  drawnFinal: 'higher-seed',
  draftRounds: 20,
  teamScoring: 'best-of',
  changesAllowed: 5,
  slots: ['F', 'F', 'F', 'M', 'M', 'M', 'T', 'R', 'EF', 'EM', 'ET', 'ER'],
  scoreEntry: 'stats',
  statPoints: STANDARD_STAT_POINTS,
}

const coachName = (s: Season, id: string) => s.coaches.find((c) => c.id === id)?.name ?? id

/** A season's settings as someone saw them before changing any. */
export type SettingsSeen = { settings: SeasonSettings; status: SeasonStatus }

/** Saves only what differs from `was`, what the form started from: two admins' changes both stay. */
export function saveSettings(season: Season, sent: SeasonSettings, sentStatus: SeasonStatus, was?: SettingsSeen): CommandResult {
  const { settings, status } = was ? mergeSettings(season, { settings: sent, status: sentStatus }, was) : { settings: sent, status: sentStatus }
  const split = Math.round(settings.prizeSplit.reduce((a, b) => a + b, 0) * 100)
  if (split !== 100) throw new CommandError(`Prize split adds up to ${split}%, needs 100%.`)
  if (Object.values(settings.statPoints).some((p) => Object.values(p).some((v) => (v ?? 0) < 0)))
    throw new CommandError("A stat can't be worth less than nothing.")
  // Every round of a season is scored the same way: player scoring is fixed once it's under way.
  if (scoringFixed(season.status) && !sameScoring(season.settings, settings))
    throw new CommandError(`Player scoring is fixed for ${season.season}: it can only change before the season starts.`)
  if (isUnderWay(status) && !isUnderWay(season.status) && !season.rounds.some((r) => r.stage === 'regular'))
    throw new CommandError(`${season.season} can't start without a fixture: make it under Fixture first.`)
  return { season: { ...season, settings, status }, action: 'settings', detail: `Season ${season.season} settings saved` }
}

export type CoachPatch = Partial<Pick<Coach, 'paid' | 'isAdmin' | 'email' | 'owed'>>

export function updateCoach(season: Season, coachId: string, patch: CoachPatch): CommandResult {
  if (!season.coaches.some((c) => c.id === coachId)) throw new CommandError('No such coach this season.')
  const email = patch.email?.trim().toLowerCase()
  const other = email && season.coaches.find((c) => c.id !== coachId && c.email?.trim().toLowerCase() === email)
  if (other) throw new CommandError(`That sign-in is linked to ${other.name}. Reset theirs first.`)
  const name = coachName(season, coachId)
  const detail =
    'paid' in patch ? `${name} marked ${patch.paid ? 'paid' : 'unpaid'}`
    : 'isAdmin' in patch ? `${name} ${patch.isAdmin ? 'made' : 'no longer'} an admin`
    : 'email' in patch ? `${name}'s sign-in linked`
    : `${name} updated`
  return {
    season: { ...season, coaches: season.coaches.map((c) => (c.id === coachId ? { ...c, ...patch } : c)) },
    action: 'coaches',
    detail,
  }
}

const requireSetup = (season: Season) => {
  if (season.status !== 'setup') throw new CommandError('Coaches and draft order are fixed once the draft opens.')
}

/** Someone new by name, or a former coach (by person) rejoining. */
export type NewCoach = { name: string } | { personId: string }

/**
 * Adds a coach to a season being set up: a former coach rejoins as the same person (history and
 * sign-in included), and someone new gets an id nobody in the league has had. `people` is everyone
 * who has coached in the league (the gateway supplies it). They go last in the draft order, which
 * then needs setting again.
 */
export function addCoach(season: Season, input: NewCoach, people: LeaguePerson[]): CommandResult {
  requireSetup(season)
  const coach = 'personId' in input ? formerCoach(season, input.personId, people) : newCoach(season, input.name, people)
  return {
    season: {
      ...season,
      coaches: [...season.coaches, coach],
      draftOrderSet: undefined,
      lists: { ...season.lists, [coach.id]: [] },
    },
    action: 'coaches',
    detail: `${coach.name} ${'personId' in input ? 'rejoins' : 'added to'} ${season.season}`,
  }
}

function newCoach(season: Season, name: string, people: LeaguePerson[]): Coach {
  const trimmed = name.trim()
  if (!trimmed) throw new CommandError('A coach needs a name.')
  if (season.coaches.some((c) => c.name.toLowerCase() === trimmed.toLowerCase()))
    throw new CommandError(`${trimmed} is already in ${season.season}.`)
  requireNewName(trimmed, people)
  const id = uniqueId(trimmed, takenIds(season, people))
  return { id, personId: id, name: trimmed, draftPosition: season.coaches.length + 1, owed: 0, paid: false }
}

function formerCoach(season: Season, personId: string, people: LeaguePerson[]): Coach {
  const person = people.find((p) => p.personId === personId)
  if (!person) throw new CommandError('No such former coach.')
  if (season.coaches.some((c) => c.personId === personId)) throw new CommandError(`${person.name} is already in ${season.season}.`)
  if (season.coaches.some((c) => c.name.toLowerCase() === person.name.toLowerCase()))
    throw new CommandError(`Someone in ${season.season} is already called ${person.name}.`)
  // They come back under the id they last had, unless someone in this season has it.
  const id = season.coaches.some((c) => c.id === person.coachId) ? uniqueId(person.name, takenIds(season, people)) : person.coachId
  return { id, personId, name: person.name, draftPosition: season.coaches.length + 1, owed: 0, paid: false }
}

/**
 * Takes a coach out of a season that's being set up: their (empty) list goes, and the draft order
 * closes the gap. A fixture already made included them, so it's cleared to be made again. The
 * season's only admin stays, so nobody is locked out of setting it up.
 */
export function removeCoach(season: Season, coachId: string): CommandResult {
  requireSetup(season)
  const coach = season.coaches.find((c) => c.id === coachId)
  if (!coach) throw new CommandError('No such coach.')
  if (coach.isAdmin && !season.coaches.some((c) => c.isAdmin && c.id !== coachId))
    throw new CommandError(`${coach.name} is the only admin of ${season.season}. Make someone else an admin first.`)
  const order = season.coaches
    .filter((c) => c.id !== coachId)
    .sort((a, b) => a.draftPosition - b.draftPosition)
    .map((c) => c.id)
  const { [coachId]: _, ...lists } = season.lists
  const hadFixture = season.rounds.length > 0
  return {
    season: {
      ...season,
      coaches: season.coaches.filter((c) => c.id !== coachId).map((c) => ({ ...c, draftPosition: order.indexOf(c.id) + 1 })),
      lists,
      rounds: hadFixture ? [] : season.rounds,
    },
    action: 'coaches',
    detail: `${coach.name} removed from ${season.season}${hadFixture ? '. The fixture was cleared: make it again' : ''}`,
  }
}

/**
 * A person's new name, in one season: their coach, and the honour roll and records, which keep
 * names as text. `oldNames` is every name the person has had in any season. A rename runs on every
 * season (the gateway does that); parts with nothing to change stay the same objects, so
 * `renameTouches` says whether a season changed at all.
 */
export function renameCoach(season: Season, personId: string, name: string, oldNames: string[]): CommandResult {
  const next = name.trim()
  if (!next) throw new CommandError('A coach needs a name.')
  if (season.coaches.some((c) => c.personId !== personId && c.name.toLowerCase() === next.toLowerCase()))
    throw new CommandError(`${next} is already a coach in ${season.season}.`)
  const old = (n: string | null) => n !== null && n !== next && oldNames.includes(n)
  const coaches = season.coaches.some((c) => c.personId === personId && c.name !== next)
    ? season.coaches.map((c) => (c.personId === personId ? { ...c, name: next } : c))
    : season.coaches
  const honourRoll = season.honourRoll.some((h) => old(h.winner) || old(h.runnerUp))
    ? season.honourRoll.map((h) => ({ ...h, winner: old(h.winner) ? next : h.winner, runnerUp: old(h.runnerUp) ? next : h.runnerUp }))
    : season.honourRoll
  const records = season.records.some((r) => old(r.coach))
    ? season.records.map((r) => (old(r.coach) ? { ...r, coach: next } : r))
    : season.records
  const was = season.coaches.find((c) => c.personId === personId)?.name ?? oldNames.find((n) => n !== next) ?? next
  return { season: { ...season, coaches, honourRoll, records }, action: 'coaches', detail: `${was} renamed ${next}` }
}

/** Whether a rename changed anything in this season. */
export const renameTouches = (before: Season, after: Season) =>
  before.coaches !== after.coaches || before.honourRoll !== after.honourRoll || before.records !== after.records

/** Every coach id, first pick first. */
export const draftOrder = (season: Season) => [...season.coaches].sort((a, b) => a.draftPosition - b.draftPosition).map((c) => c.id)

/** `order` is every coach id, first pick first; `was` is the order it was changed from. */
export function setDraftOrder(season: Season, order: string[], was?: string[]): CommandResult {
  requireSetup(season)
  const ids = season.coaches.map((c) => c.id).sort()
  if (order.length !== ids.length || [...order].sort().join() !== ids.join())
    throw new CommandError('The draft order must list every coach once.')
  const now = draftOrder(season).join()
  if (was && now !== was.join() && now !== order.join())
    throw new ChangedError('Someone else changed the draft order. Check it, then try again.')
  return {
    season: {
      ...season,
      coaches: season.coaches.map((c) => ({ ...c, draftPosition: order.indexOf(c.id) + 1 })),
      draftOrderSet: true,
    },
    action: 'coaches',
    detail: `Draft order: ${order.map((id) => coachName(season, id)).join(', ')}`,
  }
}

export type ScoreEdit = {
  match: number
  side: 'home' | 'away'
  slot: number
  /** For a season that takes points. */
  points?: number | null
  /** For a season that takes stats. Empty clears the score. */
  stats?: StatLine
  dnp?: boolean
  /** Whose score it is. The edit follows them if their team changed since, and never lands on anyone else. */
  player?: string
  club?: string | null
  /** The score as it was before this edit. If someone else has changed it since, nothing is saved. */
  was?: { points?: number | null; stats?: StatLine }
}

export function saveScores(before: Season, round: number, sent: ScoreEdit[]): CommandResult {
  if (before.lockedRounds.includes(round)) throw new CommandError(`Round ${round} is locked.`)
  if (!before.rounds.some((x) => x.round === round)) throw new CommandError('No such round.')
  // Rule 2.6: a coach who didn't name a team plays last round's, so scores go against that team.
  const carried = carryOverLineups(before, round)
  const season = carried.season
  const r = season.rounds.find((x) => x.round === round)!
  const edits = placeScoreEdits(r, sent)
  const entry = scoreEntries[season.settings.scoreEntry]
  const apply = (slots: Slot[], mi: number, side: ScoreEdit['side']) =>
    slots.map((s, si) => {
      const e = edits.find((x) => x.match === mi && x.side === side && x.slot === si)
      if (!e) return s
      const next = { ...entry(s, e, season.settings) }
      if ('dnp' in e) next.dnp = e.dnp || undefined
      return next
    })
  const rulings = edits.filter((e) => 'dnp' in e).length
  return {
    season: {
      ...season,
      rounds: season.rounds.map((x) =>
        x !== r
          ? x
          : { ...x, matches: x.matches.map((m, mi) => ({ ...m, homeLineup: apply(m.homeLineup, mi, 'home'), awayLineup: apply(m.awayLineup, mi, 'away') })) }
      ),
    },
    action: rulings ? 'ruling' : 'score',
    detail: `${r.stage === 'regular' ? `Round ${round}` : r.name}: ${plural(edits.length, 'score')} updated${rulings ? `, ${plural(rulings, 'did-not-play ruling')}` : ''}${carried.coaches.length ? `, ${plural(carried.coaches.length, 'team')} carried over` : ''}`,
  }
}

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`

export function setRoundLock(season: Season, round: number, locked: boolean): CommandResult {
  const lockedRounds = locked
    ? [...new Set([...season.lockedRounds, round])].sort((a, b) => a - b)
    : season.lockedRounds.filter((r) => r !== round)
  return { season: { ...season, lockedRounds }, action: 'round-lock', detail: `Round ${round} ${locked ? 'locked' : 'unlocked'}` }
}

export type NewSeasonInput = {
  year: number
  returningCoachIds: string[]
  newCoachNames: string[]
  /** Former coaches who sat out the previous season and come back in this one. */
  formerPersonIds?: string[]
  copyRules: boolean
  copyPlayers: boolean
}

/** Starts a season from the previous one. New seasons begin here, not in a spreadsheet. */
export function createSeason(previous: Season, input: NewSeasonInput, people: LeaguePerson[] = []): CommandResult {
  const taken = takenIds(previous, people)
  const returning = previous.coaches
    .filter((c) => input.returningCoachIds.includes(c.id))
    .map((c) => ({ id: c.id, personId: c.personId, name: c.name }))
  for (const personId of input.formerPersonIds ?? []) {
    if (returning.some((r) => r.personId === personId)) continue
    const person = people.find((p) => p.personId === personId)
    if (!person) throw new CommandError('No such former coach.')
    const id = returning.some((r) => r.id === person.coachId) ? uniqueId(person.name, taken) : person.coachId
    taken.add(id)
    returning.push({ id, personId, name: person.name })
  }
  const added: { id: string; personId: string; name: string }[] = []
  for (const name of input.newCoachNames.map((n) => n.trim()).filter(Boolean)) {
    if ([...returning, ...added].some((c) => c.name.toLowerCase() === name.toLowerCase()))
      throw new CommandError(`Two coaches are called ${name}.`)
    requireNewName(name, people)
    const id = uniqueId(name, taken)
    taken.add(id)
    added.push({ id, personId: id, name })
  }
  const coaches: Coach[] = [...returning, ...added].map((c, i) => ({
    id: c.id, personId: c.personId, name: c.name, draftPosition: i + 1, owed: 0, paid: false,
  }))
  if (coaches.length < 2) throw new CommandError('A season needs at least two coaches.')
  if (new Set(coaches.map((c) => c.id)).size !== coaches.length) throw new CommandError('Two coaches have the same id. Rename one of them first.')
  return {
    season: {
      season: input.year,
      status: 'setup',
      lockedRounds: [],
      // New seasons enter stats; a copy keeps last season's points per stat.
      settings: input.copyRules ? { ...previous.settings, scoreEntry: 'stats' } : defaultSettings,
      coaches,
      rounds: [],
      lists: Object.fromEntries(coaches.map((c) => [c.id, []])),
      players: input.copyPlayers ? previous.players : [],
      honourRoll: previous.honourRoll,
      records: previous.records,
      audit: [],
    },
    action: 'settings',
    detail: `${input.year} season started with ${coaches.length} coaches`,
  }
}
