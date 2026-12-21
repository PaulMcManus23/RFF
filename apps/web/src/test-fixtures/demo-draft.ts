// A made-up season at draft time: the demo coaches and AFL pool, empty lists, a short draft.
import { draftState, makePick, openDraft } from '@/lib/rff/draft'
import { availablePlayers } from '@/lib/rff/list-rules'
import type { Season } from '@/lib/rff/types'
import { demoSeason } from './demo-season'

/**
 * The demo season back at draft time: same year, coaches and pool, nothing drafted and no rounds
 * yet, `rounds` draft rounds. (The same year, so pages that open the current season show it.)
 */
export function demoSetupSeason(rounds = 20): Season {
  return {
    ...structuredClone(demoSeason),
    status: 'setup',
    lockedRounds: [],
    rounds: [],
    lists: Object.fromEntries(demoSeason.coaches.map((c) => [c.id, []])),
    settings: { ...demoSeason.settings, draftRounds: rounds },
    audit: [],
  }
}

/** The draft opened and `picks` picks made, each taking the first available player. */
export function demoDraftSeason(picks = 0, rounds = 20): Season {
  let season = openDraft(demoSetupSeason(rounds)).season
  for (let i = 0; i < picks; i++) {
    const coachId = draftState(season).next!.coachId
    season = makePick(season, {
      coachId,
      player: availablePlayers(season)[0],
    }).season
  }
  return season
}
