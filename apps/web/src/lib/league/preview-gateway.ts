import { importPlayers } from '@/lib/rff/afl-import'
import type { CommandResult } from '@/lib/rff/command'
import * as draft from '@/lib/rff/draft'
import * as fixture from '@/lib/rff/fixture'
import { submitLineup } from '@/lib/rff/lineup-rules'
import { applyListChange } from '@/lib/rff/list-rules'
import * as commands from '@/lib/rff/season-commands'
import type { Season } from '@/lib/rff/types'
import type { LeagueGateway, LiveListener, SeasonVisits } from './gateway'

type Options = {
  /** Where a season comes from the first time it's asked for. */
  load: (year: number) => Promise<Season>
  /** The years there are seasons for, before any are created in memory. */
  years: () => Promise<number[]>
  /** Display name of whoever is acting (the API takes this from the sign-in token). */
  currentUser: () => string
  now?: () => Date
  /** Who has opened the app (nobody, unless a story or test says). */
  visits?: SeasonVisits
}

/**
 * Keeps seasons in memory and runs the same pure commands the API will. Changes last until
 * the page reloads. Used by the preview build, Storybook and view-model tests.
 */
export function createPreviewGateway({
  load,
  years,
  currentUser,
  now = () => new Date(),
  visits = { coaches: [], unlinked: [] },
}: Options): LeagueGateway {
  const seasons = new Map<number, Season>()
  const listeners = new Set<LiveListener>()

  const get = async (year: number) => {
    if (!seasons.has(year)) seasons.set(year, await load(year))
    return seasons.get(year)!
  }
  // Like the API: the command runs at one moment, which is also when the log says it happened.
  const run = async (year: number, command: (s: Season, at: Date) => CommandResult) => {
    const at = now()
    const { season, action, detail } = command(await get(year), at)
    const saved: Season = {
      ...season,
      audit: [
        { at: at.toISOString(), by: currentUser(), action, detail },
        ...season.audit,
      ],
    }
    seasons.set(saved.season, saved)
    listeners.forEach((l) => l.changed(saved.season))
    return saved
  }

  return {
    listSeasons: async () => {
      const all = [...new Set([...(await years()), ...seasons.keys()])].sort((a, b) => a - b)
      return Promise.all(all.map(async (year) => ({ year, status: (await get(year)).status })))
    },
    getSeason: get,
    getVisits: async () => visits,
    changeList: (y, change) => run(y, (s) => applyListChange(s, change)),
    submitLineup: (y, lineup) => run(y, (s, at) => submitLineup(s, lineup, at)),
    saveScores: (y, round, edits) =>
      run(y, (s) => commands.saveScores(s, round, edits)),
    saveSettings: (y, settings, status) =>
      run(y, (s) => commands.saveSettings(s, settings, status)),
    setRoundLock: (y, round, locked) =>
      run(y, (s) => commands.setRoundLock(s, round, locked)),
    makeFixture: (y, rounds) => run(y, (s) => fixture.makeFixture(s, rounds)),
    scheduleFinals: (y, name) => run(y, (s) => fixture.scheduleFinals(s, name)),
    setLockouts: (y, lockouts) => run(y, (s) => fixture.setLockouts(s, lockouts)),
    updateCoach: (y, id, patch) =>
      run(y, (s) => commands.updateCoach(s, id, patch)),
    addCoach: (y, name) => run(y, (s) => commands.addCoach(s, name)),
    removeCoach: (y, id) => run(y, (s) => commands.removeCoach(s, id)),
    setDraftOrder: (y, order) =>
      run(y, (s) => commands.setDraftOrder(s, order)),
    openDraft: (y) => run(y, draft.openDraft),
    makePick: (y, pick) => run(y, (s) => draft.makePick(s, pick)),
    undoPick: (y) => run(y, draft.undoPick),
    resetDraft: (y) => run(y, draft.resetDraft),
    // Everything happens in this tab, so changes are always "live".
    watch: (listener) => {
      listeners.add(listener)
      listener.status('live')
      return () => listeners.delete(listener)
    },
    importPlayers: (y, rows) => run(y, (s) => importPlayers(s, rows)),
    createSeason: async (fromYear, input) => {
      if (seasons.has(input.year))
        throw new commands.CommandError(`${input.year} already exists.`)
      return run(fromYear, (s) => commands.createSeason(s, input))
    },
  }
}
