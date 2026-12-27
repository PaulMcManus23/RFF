// A made-up season at draft time: the demo coaches and AFL pool, empty lists, a short draft.
import { draftState, makePick, openDraft } from '@/lib/rff/draft'
import { availablePlayers } from '@/lib/rff/list-rules'
import type { Season, SlotCode } from '@/lib/rff/types'
import type { Wish } from '@/lib/rff/wish-list'
import { demoAflByes, demoSeason } from './demo-season'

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

/**
 * Alex 13 rounds into the draft, most of their players tagged and the AFL's byes in: a forward short
 * in round 12, without a ruck in round 13, and covered in round 21.
 */
export function demoByePlanning(): { season: Season; jottings: Wish[] } {
  const season = { ...demoDraftSeason(104), aflByes: demoAflByes }
  const tags: SlotCode[][] = [['F'], ['M'], ['M'], ['M', 'T'], ['M'], ['F'], ['F'], ['F', 'M'], ['M'], ['T'], [], ['R']]
  const jottings = tags.map((positions, i) => {
    const { player, club } = season.lists.alex[i]
    return { player, club, note: '', positions, smokie: false, wished: false, rank: 0 }
  })
  return { season, jottings }
}
