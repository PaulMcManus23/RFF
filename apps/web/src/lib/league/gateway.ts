// The app's only door to league data. Pages and view models depend on this interface, never on
// fetch, the cache or the API's shape (dependency inversion). Implementations:
//  - preview-gateway.ts: in memory, for the preview build, Storybook and tests
//  - http-gateway.ts (with the API): calls /api/... and returns the server's season
import type { ImportRow } from '@/lib/rff/afl-import'
import type { UnclaimedCoach } from '@/lib/rff/coach-claims'
import type { DraftPick, MakePick } from '@/lib/rff/draft'
import type { SubmitLineup } from '@/lib/rff/lineup-rules'
import type { ListChange } from '@/lib/rff/list-rules'
import type { LeaguePerson } from '@/lib/rff/people'
import type { PlayerForm, PlayerSeason } from '@/lib/rff/player-form'
import type { PlayerGame, StatRound } from '@/lib/rff/player-stats'
import type {
  CoachPatch,
  NewCoach,
  NewSeasonInput,
  ScoreEdit,
  SettingsSeen,
} from '@/lib/rff/season-commands'
import type { Lockout } from '@/lib/rff/fixture'
import type { Wish, WishChange } from '@/lib/rff/wish-list'
import type { SeasonSummary } from '@/lib/rff/seasons'
import type { Season, SeasonSettings, SeasonStatus } from '@/lib/rff/types'

/** How the app hears about other people's changes: pushed live, or by polling. */
export type LiveStatus = 'connecting' | 'live' | 'polling'

export type LiveListener = {
  /** A season changed (someone else's change, or this app's own echoed back). No year: any may have. */
  changed: (year?: number) => void
  status: (status: LiveStatus) => void
}

/** When someone last opened the app, and how many times they have. */
export type Visit = { lastSeen: string; visits: number }

/** Who has opened the app: a season's coaches, and sign-ins that aren't linked to a coach. */
export type SeasonVisits = {
  coaches: ({ coachId: string } & Visit)[]
  unlinked: ({ email: string } & Visit)[]
}

/** Every write returns the season as it now stands, so callers can refresh in one step. */
export interface LeagueGateway {
  /** Every season, oldest first, with where it's up to. */
  listSeasons(): Promise<SeasonSummary[]>
  getSeason(year: number): Promise<Season>

  changeList(year: number, change: ListChange): Promise<Season>
  submitLineup(year: number, lineup: SubmitLineup): Promise<Season>
  saveScores(year: number, round: number, edits: ScoreEdit[]): Promise<Season>
  makePick(year: number, pick: MakePick): Promise<Season>

  /**
   * The signed-in coach's own wish list and notes for the draft, in order. Private: never part of the
   * season, and other people's apps don't hear about changes. The API goes by the sign-in, not `coachId`.
   */
  getJottings(year: number, coachId: string): Promise<Wish[]>
  /** Changes them, saying only what's different, and returns them all. */
  saveJottings(
    year: number,
    coachId: string,
    changes: WishChange[]
  ): Promise<Wish[]>

  /** The coaches nobody signs in as yet. Anyone signed in may ask, so someone new can say who they are. */
  listUnclaimed(): Promise<UnclaimedCoach[]>
  /** Links the signed-in person to a coach nobody signs in as yet, which lets them into the league. */
  claimCoach(year: number, coachId: string): Promise<Season>

  /** Starts listening for changes. Returns a function that stops. */
  watch(listener: LiveListener): () => void

  // Admin
  getVisits(year: number): Promise<SeasonVisits>
  saveSettings(
    year: number,
    settings: SeasonSettings,
    status: SeasonStatus,
    /** What the form started from: only what differs from it is saved. */
    was: SettingsSeen
  ): Promise<Season>
  setRoundLock(year: number, round: number, locked: boolean): Promise<Season>
  /** Makes (or remakes) the regular-season fixture, before the season starts. */
  makeFixture(year: number, rounds: number): Promise<Season>
  /** Schedules the next finals week; `name` defaults to the week's usual name. */
  scheduleFinals(year: number, name?: string): Promise<Season>
  /** Sets rounds' AFL round and lockout time (the AFL round's first bounce). */
  setLockouts(year: number, lockouts: Lockout[]): Promise<Season>
  /** Fetches which AFL clubs have a bye in each round, and saves them to the season. */
  loadAflByes(year: number): Promise<Season>
  updateCoach(year: number, coachId: string, patch: CoachPatch): Promise<Season>
  /** Takes a coach's sign-in off them, in every season, so the coach can be claimed again. */
  resetSignIn(year: number, coachId: string): Promise<Season>
  /** Everyone who has coached in the league, for adding a former coach back. */
  listPeople(): Promise<LeaguePerson[]>
  /** Adds someone new, or a former coach rejoining, to a season being set up. */
  addCoach(year: number, coach: NewCoach): Promise<Season>
  /**
   * Renames a coach (the person) in every season they're in, and in every season's honour roll and
   * records. Returns the season `year`; the others change too.
   */
  renameCoach(year: number, coachId: string, name: string): Promise<Season>
  /** Takes a coach out of a season being set up (and clears a fixture already made). */
  removeCoach(year: number, coachId: string): Promise<Season>
  /** `was` is the order it was changed from: refused if someone else has changed it since. */
  setDraftOrder(year: number, order: string[], was: string[]): Promise<Season>
  openDraft(year: number): Promise<Season>
  /** Takes back the last pick, refused if it isn't `pick` any more. */
  undoPick(year: number, pick: Pick<DraftPick, 'overall' | 'player'>): Promise<Season>
  /** Clears every pick and puts the season back to setup, until a round has scores. */
  resetDraft(year: number): Promise<Season>
  /** The AFL's own club lists for the season, with player ids. Changes nothing: preview, then import. */
  fetchAflPlayers(year: number): Promise<ImportRow[]>
  /** The AFL's rounds, and how much of each one's player stats is stored. */
  getStatRounds(year: number): Promise<StatRound[]>
  /** Fetches a round's player stats from the AFL and stores them, replacing any already there. */
  loadStats(year: number, round: number): Promise<StatRound>
  /** The player games stored for an AFL round. */
  getRoundGames(year: number, aflRound: number): Promise<PlayerGame[]>
  /** How every AFL player has gone: this season, or last year until a round is loaded. */
  getPlayerForm(year: number): Promise<PlayerForm>
  /** One player's season round by round, from the same year as their form. */
  getPlayerSeason(year: number, aflId: number): Promise<PlayerSeason>
  importPlayers(year: number, rows: ImportRow[]): Promise<Season>
  createSeason(fromYear: number, input: NewSeasonInput): Promise<Season>
}
