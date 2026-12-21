import { describe, expect, it, vi } from 'vitest'
import type { LiveStatus } from './gateway'
import { watchSeasons } from './live-connection'

/** Just enough of @microsoft/signalr: one connection whose start() resolves or fails as told. */
function fakeSignalR(start: () => Promise<void>) {
  const handlers: Record<string, (...args: never[]) => void> = {}
  const connection = {
    on: (name: string, fn: (...args: never[]) => void) =>
      void (handlers[name] = fn),
    onreconnecting: (fn: () => void) => void (handlers.reconnecting = fn),
    onreconnected: (fn: () => void) => void (handlers.reconnected = fn),
    onclose: (fn: () => void) => void (handlers.close = fn),
    start: vi.fn(start),
    stop: vi.fn(async () => {}),
  }
  const urls: string[] = []
  const builder = {
    withUrl: (url: string) => (urls.push(url), builder),
    withAutomaticReconnect: () => builder,
    configureLogging: () => builder,
    build: () => connection,
  }
  const module = {
    HubConnectionBuilder: vi.fn(function () {
      return builder
    }),
    LogLevel: { None: 6 },
  }
  return { load: async () => module as never, connection, handlers, urls }
}

function listen() {
  const statuses: LiveStatus[] = []
  const changed: (number | undefined)[] = []
  return {
    statuses,
    changed,
    listener: {
      status: (s: LiveStatus) => void statuses.push(s),
      changed: (y?: number) => void changed.push(y),
    },
  }
}

describe('live connection', () => {
  it('connects to /api/live and passes on season changes', async () => {
    const fake = fakeSignalR(async () => {})
    const { statuses, changed, listener } = listen()

    const stop = watchSeasons(listener, { baseUrl: '/api', load: fake.load })
    await vi.waitFor(() => expect(statuses).toEqual(['connecting', 'live']))
    fake.handlers.seasonChanged(2031 as never)

    expect(fake.urls).toEqual(['/api/live'])
    expect(changed).toEqual([2031])
    stop()
    expect(fake.connection.stop).toHaveBeenCalled()
  })

  it('refetches everything after a reconnect, since messages were missed', async () => {
    const fake = fakeSignalR(async () => {})
    const { statuses, changed, listener } = listen()
    watchSeasons(listener, { baseUrl: '/api', load: fake.load })
    await vi.waitFor(() => expect(statuses[statuses.length - 1]).toBe('live'))

    fake.handlers.reconnecting()
    fake.handlers.reconnected()

    expect(statuses.slice(-2)).toEqual(['polling', 'live'])
    expect(changed).toEqual([undefined])
  })

  it('polls, without asking again, when the site has no live updates', async () => {
    const fake = fakeSignalR(() =>
      Promise.reject(Object.assign(new Error('Not Found'), { statusCode: 404 }))
    )
    const { statuses, listener } = listen()

    watchSeasons(listener, { baseUrl: '/api', load: fake.load, retryMs: 1 })
    await vi.waitFor(() => expect(statuses).toEqual(['connecting', 'polling']))
    await new Promise((r) => setTimeout(r, 20))

    expect(fake.connection.start).toHaveBeenCalledTimes(1)
  })

  it('tries again later when the connection fails', async () => {
    let calls = 0
    const fake = fakeSignalR(() =>
      ++calls === 1 ? Promise.reject(new Error('offline')) : Promise.resolve()
    )
    const { statuses, listener } = listen()

    const stop = watchSeasons(listener, {
      baseUrl: '/api',
      load: fake.load,
      retryMs: 1,
    })
    await vi.waitFor(() =>
      expect(statuses).toEqual(['connecting', 'polling', 'connecting', 'live'])
    )
    stop()
  })
})
