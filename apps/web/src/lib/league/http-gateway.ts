import type { ImportRow } from '@/lib/rff/afl-import'
import type { UnclaimedCoach } from '@/lib/rff/coach-claims'
import { ChangedError } from '@/lib/rff/command'
import type { LeaguePerson } from '@/lib/rff/people'
import type { PlayerForm, PlayerSeason } from '@/lib/rff/player-form'
import type { PlayerGame, StatRound } from '@/lib/rff/player-stats'
import { fromJson } from '@/lib/rff/season-json'
import type { SeasonSummary } from '@/lib/rff/seasons'
import type { Season } from '@/lib/rff/types'
import type { Wish } from '@/lib/rff/wish-list'
import type { LeagueGateway, SeasonVisits } from './gateway'
import { watchSeasons } from './live-connection'

/** What the API said went wrong, with its HTTP status (400 broken rule, 403 not allowed, 409 conflict...). */
export class GatewayError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'GatewayError'
    this.status = status
  }
}

type Options = {
  /** Where the API lives. Static Web Apps serves it at /api on the same site. */
  baseUrl?: string
  /** Extra headers for each call (e.g. a bearer token). SWA's sign-in cookie needs none. */
  headers?: () => Record<string, string>
  fetch?: typeof fetch
}

const fallback: Record<number, string> = {
  401: 'Your sign-in has expired. Sign in again.',
  403: "You can't do that.",
  404: 'Not found.',
  409: 'Someone else is changing this season too. Try again.',
}

/** Someone else changed the same thing first, so nothing was saved. The page now shows theirs. */
export const isChanged = (error: unknown) =>
  error instanceof ChangedError ||
  (error instanceof GatewayError && error.status === 409)

/**
 * Calls the RFF API. The server runs the same commands as the preview gateway, checks who may
 * run them, stamps the activity log and returns the season as it now stands.
 */
export function createHttpGateway({
  baseUrl = '/api',
  headers = () => ({}),
  fetch: send = fetch,
}: Options = {}): LeagueGateway {
  const call = async <T>(
    method: string,
    path: string,
    body?: unknown
  ): Promise<T> => {
    const res = await send(`${baseUrl}${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers(),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (!res.ok) {
      const problem = (await res.json().catch(() => null)) as {
        error?: string
      } | null
      throw new GatewayError(
        res.status,
        problem?.error ??
          fallback[res.status] ??
          'Something went wrong. Try again.'
      )
    }
    return (await res.json()) as T
  }
  const season = (year: number, path = '') => `/seasons/${year}${path}`
  // Every call but listSeasons, getVisits, listUnclaimed, fetchAflPlayers and the player stats returns a season, sent with its nulls left out.
  const seasonCall = async (method: string, path: string, body?: unknown) =>
    fromJson(await call<Season>(method, path, body))

  // The API leaves nulls out, and a player may have no club.
  const jottings = async (method: string, year: number, body?: unknown) =>
    (await call<Wish[]>(method, season(year, '/draft/jottings'), body)).map(
      (w) => ({ ...w, club: w.club ?? null })
    )

  return {
    listSeasons: () => call<SeasonSummary[]>('GET', '/seasons'),
    getSeason: (y) => seasonCall('GET', season(y)),
    getVisits: (y) => call<SeasonVisits>('GET', season(y, '/visits')),
    changeList: (y, change) =>
      seasonCall('POST', season(y, '/list-changes'), change),
    submitLineup: (y, lineup) =>
      seasonCall('PUT', season(y, '/lineups'), lineup),
    saveScores: (y, round, edits) =>
      seasonCall('PUT', season(y, `/rounds/${round}/scores`), edits),
    saveSettings: (y, settings, status, was) =>
      seasonCall('PUT', season(y, '/settings'), { settings, status, was }),
    setRoundLock: (y, round, locked) =>
      seasonCall('PUT', season(y, `/rounds/${round}/lock`), { locked }),
    makeFixture: (y, rounds) =>
      seasonCall('PUT', season(y, '/fixture'), { rounds }),
    scheduleFinals: (y, name) =>
      seasonCall('POST', season(y, '/finals'), { name }),
    setLockouts: (y, lockouts) =>
      seasonCall('PUT', season(y, '/lockouts'), { lockouts }),
    loadAflByes: (y) => seasonCall('PUT', season(y, '/afl-byes')),
    updateCoach: (y, id, patch) =>
      seasonCall(
        'PATCH',
        season(y, `/coaches/${encodeURIComponent(id)}`),
        patch
      ),
    listUnclaimed: () => call<UnclaimedCoach[]>('GET', '/unclaimed-coaches'),
    claimCoach: (y, id) => seasonCall('POST', season(y, `/coaches/${encodeURIComponent(id)}/claim`)),
    resetSignIn: (y, id) => seasonCall('DELETE', season(y, `/coaches/${encodeURIComponent(id)}/sign-in`)),
    listPeople: () => call<LeaguePerson[]>('GET', '/people'),
    addCoach: (y, coach) => seasonCall('POST', season(y, '/coaches'), coach),
    renameCoach: (y, id, name) => seasonCall('PUT', season(y, `/coaches/${encodeURIComponent(id)}/name`), { name }),
    removeCoach: (y, id) => seasonCall('DELETE', season(y, `/coaches/${encodeURIComponent(id)}`)),
    setDraftOrder: (y, order, was) =>
      seasonCall('PUT', season(y, '/draft-order'), { order, was }),
    openDraft: (y) => seasonCall('POST', season(y, '/draft/open')),
    makePick: (y, pick) => seasonCall('POST', season(y, '/draft/picks'), pick),
    undoPick: (y, { overall, player }) =>
      seasonCall('POST', season(y, '/draft/undo'), { overall, player }),
    resetDraft: (y) => seasonCall('POST', season(y, '/draft/reset')),
    getJottings: (y) => jottings('GET', y),
    saveJottings: (y, _, changes) => jottings('PATCH', y, changes),
    watch: (listener) => watchSeasons(listener, { baseUrl }),
    fetchAflPlayers: (y) => call<ImportRow[]>('GET', season(y, '/players/afl')),
    getStatRounds: (y) => call<StatRound[]>('GET', season(y, '/player-stats')),
    loadStats: (y, round) => call<StatRound>('PUT', season(y, `/player-stats/${round}`)),
    getRoundGames: (y, round) => call<PlayerGame[]>('GET', season(y, `/player-stats/${round}`)),
    getPlayerForm: (y) => call<PlayerForm>('GET', season(y, '/player-form')),
    getPlayerSeason: (y, aflId) => call<PlayerSeason>('GET', season(y, `/player-form/${aflId}`)),
    importPlayers: (y, rows) =>
      seasonCall('PUT', season(y, '/players'), { rows }),
    createSeason: (fromYear, input) =>
      seasonCall('POST', season(fromYear, '/next'), input),
  }
}
