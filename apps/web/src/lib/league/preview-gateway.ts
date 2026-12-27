import { importPlayers, type ImportRow } from '@/lib/rff/afl-import'
import { setAflByes } from '@/lib/rff/afl-rounds'
import * as claims from '@/lib/rff/coach-claims'
import type { CommandResult } from '@/lib/rff/command'
import * as draft from '@/lib/rff/draft'
import * as fixture from '@/lib/rff/fixture'
import { submitLineup } from '@/lib/rff/lineup-rules'
import { leaguePeople, personNamed } from '@/lib/rff/people'
import type { PlayerForm, PlayerSeason } from '@/lib/rff/player-form'
import type { PlayerGame, StatRound } from '@/lib/rff/player-stats'
import { applyListChange } from '@/lib/rff/list-rules'
import * as commands from '@/lib/rff/season-commands'
import type { AflByes, Season } from '@/lib/rff/types'
import { applyWishChanges, type Wish } from '@/lib/rff/wish-list'
import type { LeagueGateway, LiveListener, SeasonVisits } from './gateway'

type Options = {
  /** Where a season comes from the first time it's asked for. */
  load: (year: number) => Promise<Season>
  /** The years there are seasons for, before any are created in memory. */
  years: () => Promise<number[]>
  /** Display name of whoever is acting (the API takes this from the sign-in token). */
  currentUser: () => string
  /** The email someone claiming a coach signed in with (also from the sign-in). */
  currentEmail?: () => string
  now?: () => Date
  /** Who has opened the app (nobody, unless a story or test says). */
  visits?: SeasonVisits
  /** Coaches' draft jottings to start with (none, unless a story or test says). */
  jottings?: (coachId: string) => Wish[]
  /** The AFL's rounds before any are loaded here (also from the API only). */
  statRounds?: (year: number) => Promise<StatRound[]>
  /** The player games of an AFL round (none, unless a story or test says). */
  roundGames?: (year: number, aflRound: number) => PlayerGame[]
  /** Players' form (none, unless a story or test says). */
  form?: { all: (year: number) => PlayerForm; one: (year: number, aflId: number) => PlayerSeason }
  /** The AFL's club lists, which only the API can fetch (a story or test may stand in for it). */
  aflPlayers?: (year: number) => Promise<ImportRow[]>
  /** The AFL's byes (also from the API only). */
  aflByes?: (year: number) => Promise<AflByes>
}

/**
 * Keeps seasons in memory and runs the same pure commands the API will. Changes last until
 * the page reloads. Used by the preview build, Storybook and view-model tests.
 */
export function createPreviewGateway({
  load,
  years,
  currentUser,
  currentEmail = () => 'you@example.com',
  now = () => new Date(),
  visits = { coaches: [], unlinked: [] },
  jottings = () => [],
  roundGames = () => [],
  form = { all: (year) => ({ year, rounds: 0, players: [] }), one: (year) => ({ year, rounds: [] }) },
  statRounds = async () => {
    throw new commands.CommandError("The preview can't fetch from the AFL.")
  },
  aflPlayers = async () => {
    throw new commands.CommandError("The preview can't fetch from the AFL. Paste the lists instead.")
  },
  aflByes = async () => {
    throw new commands.CommandError("The preview can't fetch from the AFL.")
  },
}: Options): LeagueGateway {
  const seasons = new Map<number, Season>()
  const loadedStats = new Map<string, StatRound>()
  const statsOf = async (year: number) => (await statRounds(year)).map((r) => loadedStats.get(`${year}|${r.round}`) ?? r)
  const savedJottings = new Map<string, Wish[]>()
  const jottingsOf = (year: number, coachId: string) => savedJottings.get(`${year}|${coachId}`) ?? jottings(coachId)
  const listeners = new Set<LiveListener>()

  const get = async (year: number) => {
    if (!seasons.has(year)) seasons.set(year, await load(year))
    return seasons.get(year)!
  }
  const allYears = async () => [...new Set([...(await years()), ...seasons.keys()])].sort((a, b) => a - b)
  const unclaimed = async () => claims.unclaimedCoaches(await Promise.all((await allYears()).map(get)))
  const people = async () => leaguePeople(await Promise.all((await allYears()).map(get)))
  // Like the API: the command runs at one moment, which is also when the log says it happened.
  const run = async (year: number, command: (s: Season, at: Date) => CommandResult, by?: string) => {
    const at = now()
    return save(command(await get(year), at), at, by)
  }
  /** A sign-in is the person's: linking or resetting it in one season does so in all of them. */
  const shareSignIn = async (saved: Season, coachId: string) => {
    const { personId, email } = saved.coaches.find((c) => c.id === coachId)!
    for (const year of await allYears()) {
      const s = await get(year)
      if (s !== saved && s.coaches.some((c) => c.personId === personId))
        seasons.set(year, { ...s, coaches: s.coaches.map((c) => (c.personId === personId ? { ...c, email } : c)) })
    }
    return saved
  }
  const save = ({ season, action, detail }: CommandResult, at: Date, by = currentUser()) => {
    const saved: Season = {
      ...season,
      audit: [
        { at: at.toISOString(), by, action, detail },
        ...season.audit,
      ],
    }
    seasons.set(saved.season, saved)
    listeners.forEach((l) => l.changed(saved.season))
    return saved
  }

  return {
    listSeasons: async () => {
      return Promise.all((await allYears()).map(async (year) => ({ year, status: (await get(year)).status })))
    },
    getSeason: get,
    getVisits: async () => visits,
    changeList: (y, change) => run(y, (s) => applyListChange(s, change)),
    submitLineup: (y, lineup) => run(y, (s, at) => submitLineup(s, lineup, at)),
    saveScores: (y, round, edits) =>
      run(y, (s) => commands.saveScores(s, round, edits)),
    saveSettings: (y, settings, status, was) =>
      run(y, (s) => commands.saveSettings(s, settings, status, was)),
    setRoundLock: (y, round, locked) =>
      run(y, (s) => commands.setRoundLock(s, round, locked)),
    makeFixture: (y, rounds) => run(y, (s) => fixture.makeFixture(s, rounds)),
    scheduleFinals: (y, name) => run(y, (s) => fixture.scheduleFinals(s, name)),
    setLockouts: (y, lockouts) => run(y, (s) => fixture.setLockouts(s, lockouts)),
    loadAflByes: async (y) => {
      const byes = await aflByes(y)
      return run(y, (s) => setAflByes(s, byes))
    },
    updateCoach: async (y, id, patch) => {
      const saved = await run(y, (s) => commands.updateCoach(s, id, patch))
      return 'email' in patch ? shareSignIn(saved, id) : saved
    },
    listUnclaimed: unclaimed,
    claimCoach: async (y, id) => {
      const coach = (await unclaimed()).find((c) => c.year === y && c.coachId === id)
      if (!coach) throw new commands.CommandError("That coach can't be claimed any more. Pick another, or ask an admin to link your sign-in.")
      return shareSignIn(await run(y, (s) => claims.claimCoach(s, id, currentEmail()), coach.name), id)
    },
    resetSignIn: async (y, id) => shareSignIn(await run(y, (s) => claims.resetSignIn(s, id)), id),
    listPeople: people,
    addCoach: async (y, coach) => {
      const everyone = await people()
      return run(y, (s) => commands.addCoach(s, coach, everyone))
    },
    // Like the API: every season is checked before any changes.
    renameCoach: async (y, id, name) => {
      const coach = (await get(y)).coaches.find((c) => c.id === id)
      if (!coach) throw new commands.CommandError('No such coach.')
      const all = await Promise.all((await allYears()).map(get))
      // A name is one person's across the league: the honour roll and records keep names as text.
      const other = personNamed(name, leaguePeople(all).filter((p) => p.personId !== coach.personId))
      if (other) throw new commands.CommandError(`${other.name} is already a coach in the league (${other.lastSeason}).`)
      const oldNames = [...new Set(all.flatMap((s) => s.coaches).filter((c) => c.personId === coach.personId).map((c) => c.name))]
      const at = now()
      const changed = all
        .map((s) => ({ before: s, result: commands.renameCoach(s, coach.personId, name, oldNames) }))
        .filter(({ before, result }) => commands.renameTouches(before, result.season))
      changed.forEach(({ result }) => save(result, at))
      return get(y)
    },
    removeCoach: (y, id) => run(y, (s) => commands.removeCoach(s, id)),
    setDraftOrder: (y, order, was) =>
      run(y, (s) => commands.setDraftOrder(s, order, was)),
    openDraft: (y) => run(y, draft.openDraft),
    makePick: (y, pick) => run(y, (s) => draft.makePick(s, pick)),
    undoPick: (y, pick) => run(y, (s) => draft.undoPick(s, pick)),
    resetDraft: (y) => run(y, draft.resetDraft),
    getJottings: async (y, coachId) => jottingsOf(y, coachId),
    saveJottings: async (y, coachId, changes) => {
      const all = applyWishChanges(jottingsOf(y, coachId), changes)
      savedJottings.set(`${y}|${coachId}`, all)
      return all
    },
    // Everything happens in this tab, so changes are always "live".
    watch: (listener) => {
      listeners.add(listener)
      listener.status('live')
      return () => listeners.delete(listener)
    },
    fetchAflPlayers: aflPlayers,
    getStatRounds: statsOf,
    loadStats: async (y, round) => {
      const found = (await statsOf(y)).find((r) => r.round === round)
      if (!found?.finished) throw new commands.CommandError('That round has no finished matches yet.')
      const loaded = { ...found, loaded: found.finished, fetchedAt: now().toISOString() }
      loadedStats.set(`${y}|${round}`, loaded)
      return loaded
    },
    getRoundGames: async (y, round) => roundGames(y, round),
    getPlayerForm: async (y) => form.all(y),
    getPlayerSeason: async (y, aflId) => form.one(y, aflId),
    importPlayers: (y, rows) => run(y, (s) => importPlayers(s, rows)),
    createSeason: async (fromYear, input) => {
      if ((await allYears()).includes(input.year))
        throw new commands.CommandError(`${input.year} already exists.`)
      const everyone = await people()
      return run(fromYear, (s) => commands.createSeason(s, input, everyone))
    },
  }
}
