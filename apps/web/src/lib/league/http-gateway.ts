import type { Season } from '@/lib/rff/types'
import type { SeasonSummary } from '@/lib/rff/seasons'
import type { LeagueGateway } from './gateway'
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
  409: 'Someone else changed this season. Reload and try again.',
}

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

  return {
    listSeasons: () => call<SeasonSummary[]>('GET', '/seasons'),
    getSeason: (y) => call<Season>('GET', season(y)),
    changeList: (y, change) => call('POST', season(y, '/list-changes'), change),
    submitLineup: (y, lineup) => call('PUT', season(y, '/lineups'), lineup),
    saveScores: (y, round, edits) =>
      call('PUT', season(y, `/rounds/${round}/scores`), edits),
    saveSettings: (y, settings, status) =>
      call('PUT', season(y, '/settings'), { settings, status }),
    setRoundLock: (y, round, locked) =>
      call('PUT', season(y, `/rounds/${round}/lock`), { locked }),
    makeFixture: (y, rounds) => call('PUT', season(y, '/fixture'), { rounds }),
    scheduleFinals: (y, name) => call('POST', season(y, '/finals'), { name }),
    setLockouts: (y, lockouts) => call('PUT', season(y, '/lockouts'), { lockouts }),
    updateCoach: (y, id, patch) =>
      call('PATCH', season(y, `/coaches/${encodeURIComponent(id)}`), patch),
    addCoach: (y, name) => call('POST', season(y, '/coaches'), { name }),
    setDraftOrder: (y, order) =>
      call('PUT', season(y, '/draft-order'), { order }),
    openDraft: (y) => call('POST', season(y, '/draft/open')),
    makePick: (y, pick) => call('POST', season(y, '/draft/picks'), pick),
    undoPick: (y) => call('DELETE', season(y, '/draft/picks/last')),
    resetDraft: (y) => call('POST', season(y, '/draft/reset')),
    watch: (listener) => watchSeasons(listener, { baseUrl }),
    importPlayers: (y, rows) => call('PUT', season(y, '/players'), { rows }),
    createSeason: (fromYear, input) =>
      call('POST', season(fromYear, '/next'), input),
  }
}
