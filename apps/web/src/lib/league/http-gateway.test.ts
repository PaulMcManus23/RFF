import { demoSeason } from '@/test-fixtures/demo-season'
import { describe, expect, it, vi } from 'vitest'
import { createHttpGateway, GatewayError } from './http-gateway'

const ok = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })

function gatewayWith(response: Response) {
  const send = vi.fn<typeof fetch>().mockResolvedValue(response)
  return {
    send,
    gateway: createHttpGateway({
      fetch: send,
      headers: () => ({ 'x-test': '1' }),
    }),
  }
}

describe('http gateway', () => {
  it('reads who has coached from /api/people', async () => {
    const robin = { personId: 'robin', name: 'Robin', coachId: 'robin', lastSeason: 2028 }
    const { send, gateway } = gatewayWith(ok([robin]))

    expect(await gateway.listPeople()).toEqual([robin])
    const [url, init] = send.mock.calls[0]
    expect(url).toBe('/api/people')
    expect(init?.method).toBe('GET')
  })

  it('reads a season from /api/seasons/{year}', async () => {
    const { send, gateway } = gatewayWith(ok(demoSeason))

    const season = await gateway.getSeason(2030)

    expect(season.season).toBe(demoSeason.season)
    const [url, init] = send.mock.calls[0]
    expect(url).toBe('/api/seasons/2030')
    expect(init?.method).toBe('GET')
    expect(init?.headers).toMatchObject({ 'x-test': '1' })
  })

  it('changes the draft wish list with a PATCH, and fills in a missing club', async () => {
    const { send, gateway } = gatewayWith(ok([{ player: 'A', note: '', positions: [], smokie: false, wished: true, rank: 1 }]))

    const all = await gateway.saveJottings(2030, 'alex', [{ player: 'A', club: null, wished: true, rank: 1 }])

    expect(all[0].club).toBeNull()
    const [url, init] = send.mock.calls[0]
    expect(url).toBe('/api/seasons/2030/draft/jottings')
    expect(init?.method).toBe('PATCH')
  })

  it("fetches the AFL's club lists", async () => {
    const rows = [{ player: 'Sam Lee', club: 'GCS', aflId: 3 }]
    const { send, gateway } = gatewayWith(ok(rows))

    expect(await gateway.fetchAflPlayers(2030)).toEqual(rows)
    expect(send.mock.calls[0][0]).toBe('/api/seasons/2030/players/afl')
  })

  it("loads a round's player stats", async () => {
    const round = { round: 5, name: 'Round 5', matches: 9, finished: 9, loaded: 9 }
    const { send, gateway } = gatewayWith(ok(round))

    expect(await gateway.loadStats(2030, 5)).toEqual(round)
    const [url, init] = send.mock.calls[0]
    expect(url).toBe('/api/seasons/2030/player-stats/5')
    expect(init?.method).toBe('PUT')
  })

  it("reads a round's player games", async () => {
    const { send, gateway } = gatewayWith(ok([]))
    await gateway.getRoundGames(2030, 0)
    expect(send.mock.calls[0][0]).toBe('/api/seasons/2030/player-stats/0')
    expect(send.mock.calls[0][1]?.method).toBe('GET')
  })

  it("reads players' form", async () => {
    const { send, gateway } = gatewayWith(ok({ year: 2029, rounds: 0, players: [] }))
    await gateway.getPlayerForm(2030)
    expect(send.mock.calls[0][0]).toBe('/api/seasons/2030/player-form')

    const one = gatewayWith(ok({ year: 2029, rounds: [] }))
    await one.gateway.getPlayerSeason(2030, 7)
    expect(one.send.mock.calls[0][0]).toBe('/api/seasons/2030/player-form/7')
  })

  it('reads who has opened the app', async () => {
    const visits = { coaches: [{ coachId: 'alex', lastSeen: '2030-04-01T09:00:00+00:00', visits: 2 }], unlinked: [] }
    const { send, gateway } = gatewayWith(ok(visits))

    expect(await gateway.getVisits(2030)).toEqual(visits)
    expect(send.mock.calls[0][0]).toBe('/api/seasons/2030/visits')
  })

  it('sends commands as JSON to the matching endpoint', async () => {
    const { send, gateway } = gatewayWith(ok(demoSeason))

    await gateway.saveScores(2030, 3, [
      { match: 0, side: 'home', slot: 1, points: 90 },
    ])

    const [url, init] = send.mock.calls[0]
    expect(url).toBe('/api/seasons/2030/rounds/3/scores')
    expect(init?.method).toBe('PUT')
    expect(JSON.parse(String(init?.body))).toEqual([
      { match: 0, side: 'home', slot: 1, points: 90 },
    ])
  })

  it.each([
    [
      'setRoundLock',
      (g: ReturnType<typeof createHttpGateway>) =>
        g.setRoundLock(2030, 4, true),
      'PUT',
      '/api/seasons/2030/rounds/4/lock',
      { locked: true },
    ],
    [
      'makeFixture',
      (g: ReturnType<typeof createHttpGateway>) => g.makeFixture(2030, 21),
      'PUT',
      '/api/seasons/2030/fixture',
      { rounds: 21 },
    ],
    [
      'scheduleFinals',
      (g: ReturnType<typeof createHttpGateway>) =>
        g.scheduleFinals(2030, 'Grand final'),
      'POST',
      '/api/seasons/2030/finals',
      { name: 'Grand final' },
    ],
    [
      'setLockouts',
      (g: ReturnType<typeof createHttpGateway>) =>
        g.setLockouts(2030, [{ round: 1, aflRound: 1, locksAt: '2030-03-14T08:40:00.000Z' }]),
      'PUT',
      '/api/seasons/2030/lockouts',
      { lockouts: [{ round: 1, aflRound: 1, locksAt: '2030-03-14T08:40:00.000Z' }] },
    ],
    [
      'undoPick',
      (g: ReturnType<typeof createHttpGateway>) => g.undoPick(2031, { overall: 6, player: 'Pat Demo' }),
      'POST',
      '/api/seasons/2031/draft/undo',
      { overall: 6, player: 'Pat Demo' },
    ],
    [
      'setDraftOrder',
      (g: ReturnType<typeof createHttpGateway>) => g.setDraftOrder(2031, ['billie', 'alex'], ['alex', 'billie']),
      'PUT',
      '/api/seasons/2031/draft-order',
      { order: ['billie', 'alex'], was: ['alex', 'billie'] },
    ],
    [
      'addCoach',
      (g: ReturnType<typeof createHttpGateway>) => g.addCoach(2030, { personId: 'robin' }),
      'POST',
      '/api/seasons/2030/coaches',
      { personId: 'robin' },
    ],
    [
      'updateCoach',
      (g: ReturnType<typeof createHttpGateway>) =>
        g.updateCoach(2030, 'a b', { paid: true }),
      'PATCH',
      '/api/seasons/2030/coaches/a%20b',
      { paid: true },
    ],
    [
      'renameCoach',
      (g: ReturnType<typeof createHttpGateway>) =>
        g.renameCoach(2030, 'a b', 'Alexander'),
      'PUT',
      '/api/seasons/2030/coaches/a%20b/name',
      { name: 'Alexander' },
    ],
    [
      'createSeason',
      (g: ReturnType<typeof createHttpGateway>) =>
        g.createSeason(2030, {
          year: 2031,
          returningCoachIds: [],
          newCoachNames: [],
          copyRules: true,
          copyPlayers: true,
        }),
      'POST',
      '/api/seasons/2030/next',
      {
        year: 2031,
        returningCoachIds: [],
        newCoachNames: [],
        copyRules: true,
        copyPlayers: true,
      },
    ],
  ])('%s calls %s', async (_, run, method, url, body) => {
    const { send, gateway } = gatewayWith(ok(demoSeason))

    await run(gateway)

    expect(send.mock.calls[0][0]).toBe(url)
    expect(send.mock.calls[0][1]?.method).toBe(method)
    expect(JSON.parse(String(send.mock.calls[0][1]?.body))).toEqual(body)
  })

  it('reads the coaches nobody has claimed', async () => {
    const unclaimed = [{ year: 2030, coachId: 'casey', name: 'Casey' }]
    const { send, gateway } = gatewayWith(ok(unclaimed))

    expect(await gateway.listUnclaimed()).toEqual(unclaimed)
    expect(send.mock.calls[0][0]).toBe('/api/unclaimed-coaches')
  })

  it.each([
    [
      'claimCoach',
      (g: ReturnType<typeof createHttpGateway>) => g.claimCoach(2031, 'a b'),
      'POST',
      '/api/seasons/2031/coaches/a%20b/claim',
    ],
    [
      'resetSignIn',
      (g: ReturnType<typeof createHttpGateway>) => g.resetSignIn(2031, 'a b'),
      'DELETE',
      '/api/seasons/2031/coaches/a%20b/sign-in',
    ],
    [
      'loadAflByes',
      (g: ReturnType<typeof createHttpGateway>) => g.loadAflByes(2030),
      'PUT',
      '/api/seasons/2030/afl-byes',
    ],
    [
      'openDraft',
      (g: ReturnType<typeof createHttpGateway>) => g.openDraft(2031),
      'POST',
      '/api/seasons/2031/draft/open',
    ],
    [
      'resetDraft',
      (g: ReturnType<typeof createHttpGateway>) => g.resetDraft(2031),
      'POST',
      '/api/seasons/2031/draft/reset',
    ],
    [
      'removeCoach',
      (g: ReturnType<typeof createHttpGateway>) => g.removeCoach(2030, 'a b'),
      'DELETE',
      '/api/seasons/2030/coaches/a%20b',
    ],
  ])('%s calls %s with no body', async (_, run, method, url) => {
    const { send, gateway } = gatewayWith(ok(demoSeason))

    await run(gateway)

    expect(send.mock.calls[0][0]).toBe(url)
    expect(send.mock.calls[0][1]?.method).toBe(method)
    expect(send.mock.calls[0][1]?.body).toBeUndefined()
  })

  it('sends a draft pick', async () => {
    const { send, gateway } = gatewayWith(ok(demoSeason))
    const pick = {
      coachId: 'billie',
      player: { player: 'Sam Lee', club: 'GCS' },
    }

    await gateway.makePick(2031, pick)

    expect(send.mock.calls[0][0]).toBe('/api/seasons/2031/draft/picks')
    expect(JSON.parse(String(send.mock.calls[0][1]?.body))).toEqual(pick)
  })

  it("passes on the API's reason when a rule is broken", async () => {
    const { gateway } = gatewayWith(
      new Response(JSON.stringify({ error: 'Round 1 is locked.' }), {
        status: 400,
      })
    )

    const error = await gateway.saveScores(2030, 1, []).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(GatewayError)
    expect(error).toMatchObject({ status: 400, message: 'Round 1 is locked.' })
  })

  it('explains a conflict even when the body is empty', async () => {
    const { gateway } = gatewayWith(new Response('', { status: 409 }))

    await expect(gateway.addCoach(2030, { name: 'Erin' })).rejects.toThrow(
      'Someone else is changing this season too'
    )
  })
})
