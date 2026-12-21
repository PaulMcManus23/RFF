import { submitLineup } from '@/lib/rff/lineup-rules'
import { applyListChange } from '@/lib/rff/list-rules'
import { importPlayers } from '@/lib/rff/afl-import'
import * as commands from '@/lib/rff/season-commands'
import type { CommandResult } from '@/lib/rff/command'
import type { Season } from '@/lib/rff/types'
import type { LeagueGateway } from './gateway'

type Options = {
  /** Where a season comes from the first time it's asked for. */
  load: (year: number) => Promise<Season>
  /** Display name of whoever is acting (the API takes this from the sign-in token). */
  currentUser: () => string
  now?: () => Date
}

/**
 * Keeps seasons in memory and runs the same pure commands the API will. Changes last until
 * the page reloads. Used by the preview build, Storybook and view-model tests.
 */
export function createPreviewGateway({ load, currentUser, now = () => new Date() }: Options): LeagueGateway {
  const seasons = new Map<number, Season>()

  const get = async (year: number) => {
    if (!seasons.has(year)) seasons.set(year, await load(year))
    return seasons.get(year)!
  }
  const run = async (year: number, command: (s: Season) => CommandResult) => {
    const { season, action, detail } = command(await get(year))
    const saved: Season = {
      ...season,
      audit: [{ at: now().toISOString(), by: currentUser(), action, detail }, ...season.audit],
    }
    seasons.set(saved.season, saved)
    return saved
  }

  return {
    getSeason: get,
    changeList: (y, change) => run(y, (s) => applyListChange(s, change)),
    submitLineup: (y, lineup) => run(y, (s) => submitLineup(s, lineup)),
    saveScores: (y, round, edits) => run(y, (s) => commands.saveScores(s, round, edits)),
    saveSettings: (y, settings, status) => run(y, (s) => commands.saveSettings(s, settings, status)),
    setRoundLock: (y, round, locked) => run(y, (s) => commands.setRoundLock(s, round, locked)),
    updateCoach: (y, id, patch) => run(y, (s) => commands.updateCoach(s, id, patch)),
    addCoach: (y, name) => run(y, (s) => commands.addCoach(s, name)),
    setDraftOrder: (y, order) => run(y, (s) => commands.setDraftOrder(s, order)),
    importPlayers: (y, rows) => run(y, (s) => importPlayers(s, rows)),
    createSeason: async (fromYear, input) => {
      if (seasons.has(input.year)) throw new commands.CommandError(`${input.year} already exists.`)
      return run(fromYear, (s) => commands.createSeason(s, input))
    },
  }
}
