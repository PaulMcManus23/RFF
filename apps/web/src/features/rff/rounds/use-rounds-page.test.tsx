import { afterEach, describe, expect, it } from 'vitest'
import { makeFixture } from '@/lib/rff/fixture'
import type { Season } from '@/lib/rff/types'
import { demoSeason } from '@/test-fixtures/demo-season'
import { useAuthStore } from '@/stores/auth-store'
import { renderWithLeague } from '@/test-utils/league'
import { useRoundsPage } from './use-rounds-page'

const ids = demoSeason.coaches.map((c) => c.id)
const signIn = (coachId: string, isAdmin = false) =>
  useAuthStore.getState().signIn({ coachId, name: 'Someone', isAdmin, token: 'preview' })

async function open(address: string, season?: Partial<Season>) {
  const { result, act } = await renderWithLeague(useRoundsPage, { address, season })
  await expect.poll(() => result.current.state).toBe('ready')
  const vm = () => {
    if (result.current.state !== 'ready') throw new Error('not ready')
    return result.current
  }
  return { vm, act }
}

/** The demo season with round 21, which has no scores, past its lockout. */
const lockedOut = {
  rounds: demoSeason.rounds.map((r) => (r.round === 21 ? { ...r, locksAt: '2000-03-12T08:40:00.000Z' } : r)),
}

describe('the rounds page', () => {
  afterEach(() => useAuthStore.getState().signOut())

  it('opens on the round the league is up to, not the last of the fixture', async () => {
    const { rounds } = makeFixture({ ...demoSeason, status: 'setup', rounds: [] }, 14).season
    const { vm, act } = await open('/rounds', { rounds, lockedRounds: [1, 2] })
    expect(vm().title).toBe('Round 3')
    await act(() => vm().next!())
    await expect.poll(() => vm().title).toBe('Round 4')
  })

  it('opens on the round the address names', async () => {
    expect((await open('/rounds?round=7')).vm().title).toBe('Round 7')
  })

  it('says when teams lock, then that there is no score of the week until there is one', async () => {
    const locking = (locksAt: string) => ({ rounds: demoSeason.rounds.map((r) => ({ ...r, locksAt })) })
    const [coming, gone] = [locking('2100-03-12T08:40:00.000Z'), locking('2000-03-12T08:40:00.000Z')]
    const text = async (round: number, season: Partial<Season>) => {
      const vm = (await open(`/rounds?round=${round}`, season)).vm()
      return vm.sow?.text ?? vm.noSowText
    }
    expect(await text(21, coming)).toMatch(/^Teams lock \w{3}, 12 Mar, /)
    expect(await text(21, gone)).toBe('No score of the week yet')
    expect(await text(24, gone)).toBe('Finals: no score-of-the-week prize')
    expect(await text(20, gone)).toMatch(/^Score of the week: /)
  })

  /** The coaches whose teams can be changed. */
  const editable = async (address: string, season?: Partial<Season>) => {
    const { vm } = await open(address, season)
    return ids.filter((id) => vm().editTeam(id))
  }

  it('lets an admin change every team, and a coach only their own', async () => {
    signIn('alex', true)
    expect(await editable('/rounds?round=21')).toEqual(ids)
    signIn('billie')
    const { vm } = await open('/rounds?round=21')
    expect(ids.map((id) => vm().editTeam(id)).filter(Boolean)).toEqual([{ coach: 'billie', round: 21 }])
  })

  it('lets only an admin change a team after the lockout, and nobody once scores are in', async () => {
    signIn('billie')
    expect(await editable('/rounds?round=21', lockedOut)).toEqual([])
    signIn('alex', true)
    expect(await editable('/rounds?round=21', lockedOut)).toEqual(ids)
    expect(await editable('/rounds?round=20')).toEqual([])
    expect(await editable('/rounds?round=24')).toEqual([])
  })

  it('names the clubs with an AFL bye', async () => {
    signIn('billie')
    expect((await open('/rounds?round=21', { aflByes: { 21: ['FRE', 'HAW'] } })).vm().aflByes).toBe('AFL byes: Fremantle and Hawthorn.')
    expect((await open('/rounds?round=21')).vm().aflByes).toBeNull()
  })

  it("links to the round's scores for whoever may enter them", async () => {
    const scores = async (round: number) => (await open(`/rounds?round=${round}`)).vm().enterScores
    signIn('billie')
    expect(await scores(21)).toEqual({ round: 21 })
    // Round 20 is locked: only an admin can unlock it.
    expect(await scores(20)).toBeNull()
    signIn('alex', true)
    expect(await scores(20)).toEqual({ round: 20 })
    signIn('')
    expect(await scores(21)).toBeNull()
  })
})
