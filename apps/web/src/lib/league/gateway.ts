// The app's only door to league data. Pages and view models depend on this interface, never on
// fetch, the cache or the API's shape (dependency inversion). Implementations:
//  - preview-gateway.ts: in memory, for the preview build, Storybook and tests
//  - http-gateway.ts (with the API): calls /api/... and returns the server's season
import type { ImportRow } from '@/lib/rff/afl-import'
import type { SubmitLineup } from '@/lib/rff/lineup-rules'
import type { ListChange } from '@/lib/rff/list-rules'
import type { CoachPatch, NewSeasonInput, ScoreEdit } from '@/lib/rff/season-commands'
import type { Season, SeasonSettings, SeasonStatus } from '@/lib/rff/types'

/** Every write returns the season as it now stands, so callers can refresh in one step. */
export interface LeagueGateway {
  getSeason(year: number): Promise<Season>

  changeList(year: number, change: ListChange): Promise<Season>
  submitLineup(year: number, lineup: SubmitLineup): Promise<Season>
  saveScores(year: number, round: number, edits: ScoreEdit[]): Promise<Season>

  // Admin
  saveSettings(year: number, settings: SeasonSettings, status: SeasonStatus): Promise<Season>
  setRoundLock(year: number, round: number, locked: boolean): Promise<Season>
  updateCoach(year: number, coachId: string, patch: CoachPatch): Promise<Season>
  addCoach(year: number, name: string): Promise<Season>
  setDraftOrder(year: number, order: string[]): Promise<Season>
  importPlayers(year: number, rows: ImportRow[]): Promise<Season>
  createSeason(fromYear: number, input: NewSeasonInput): Promise<Season>
}
