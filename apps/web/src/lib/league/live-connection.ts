// Live updates over SignalR. The API's /api/live/negotiate says where the SignalR service is and
// hands out a token; the browser then talks to the service directly. The only message is
// "seasonChanged" with a year, and the app fetches that season again. When live updates aren't
// set up, or the connection drops, the app polls instead (see useLiveUpdates).
import type { LiveListener } from './gateway'

type SignalR = typeof import('@microsoft/signalr')

type Options = {
  /** Where the API lives; the hub is at {baseUrl}/live. */
  baseUrl: string
  /** How long to wait before trying again after a failed connection. */
  retryMs?: number
  /** Loads the SignalR client (tests pass a fake). Loaded on demand so the preview build never needs it. */
  load?: () => Promise<SignalR>
}

const notSetUp = (e: unknown) =>
  (e as { statusCode?: number })?.statusCode === 404

export function watchSeasons(
  listener: LiveListener,
  {
    baseUrl,
    retryMs = 60_000,
    load = () => import('@microsoft/signalr'),
  }: Options
): () => void {
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let connection: import('@microsoft/signalr').HubConnection | undefined

  const retry = () => {
    listener.status('polling')
    if (!stopped) timer = setTimeout(start, retryMs)
  }

  async function start() {
    listener.status('connecting')
    try {
      const signalR = await load()
      connection = new signalR.HubConnectionBuilder()
        .withUrl(`${baseUrl}/live`)
        .withAutomaticReconnect()
        .configureLogging(signalR.LogLevel.None)
        .build()
      connection.on('seasonChanged', (year: number) => listener.changed(year))
      connection.onreconnecting(() => listener.status('polling'))
      // Messages sent while the connection was down are lost: fetch everything again.
      connection.onreconnected(() => {
        listener.status('live')
        listener.changed()
      })
      connection.onclose(() => !stopped && retry())
      await connection.start()
      if (stopped) return void connection.stop()
      listener.status('live')
    } catch (e) {
      // 404: this site has no SignalR service. Polling is all there is, so stop asking.
      if (notSetUp(e)) listener.status('polling')
      else retry()
    }
  }

  void start()
  return () => {
    stopped = true
    clearTimeout(timer)
    void connection?.stop()
  }
}
