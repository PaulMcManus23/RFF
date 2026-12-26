import { describe, expect, it } from 'vitest'
import { demoSeason } from '@/test-fixtures/demo-season'
import { claimCoach, resetSignIn, unclaimedCoaches } from './coach-claims'
import { CommandError } from './command'
import { updateCoach } from './season-commands'
import type { Coach, Season } from './types'

// Mirrors api/tests/Rff.Domain.Tests/CoachClaimsTests.cs.
const four: Season = { ...demoSeason, status: 'in-season', coaches: demoSeason.coaches.slice(0, 4).map((c) => ({ ...c, isAdmin: undefined })) }
const change = (season: Season, id: string, patch: Partial<Coach>): Season => ({
  ...season,
  coaches: season.coaches.map((c) => (c.id === id ? { ...c, ...patch } : c)),
})
const alexAndBillie = (season: Season) => change(change(season, 'alex', { email: 'alex@example.com' }), 'billie', { isAdmin: true })
const next: Season = { ...four, season: four.season + 1, status: 'setup' }

describe('coaches someone new can claim', () => {
  it('are the ones without a sign-in, but never an admin', () => {
    expect(unclaimedCoaches([alexAndBillie(four)])).toEqual([
      { year: four.season, coachId: 'casey', name: 'Casey' },
      { year: four.season, coachId: 'drew', name: 'Drew' },
    ])
  })

  it('go by a sign-in or being an admin in any season', () => {
    const past = alexAndBillie({ ...four, status: 'complete' })
    expect(unclaimedCoaches([past, next]).map((c) => c.name)).toEqual(['Casey', 'Drew'])
  })

  it('are offered once, from the latest season or one still going', () => {
    const withoutDrew = { ...next, coaches: next.coaches.filter((c) => c.id !== 'drew') }
    expect(unclaimedCoaches([four, withoutDrew]).map((c) => [c.year - four.season, c.coachId])).toEqual([[1, 'alex'], [1, 'billie'], [1, 'casey'], [0, 'drew']])
    expect(unclaimedCoaches([{ ...four, status: 'complete' }, withoutDrew]).map((c) => c.coachId)).toEqual(['alex', 'billie', 'casey'])
    expect(unclaimedCoaches([{ ...four, status: 'complete' }])).toHaveLength(4)
    expect(unclaimedCoaches([])).toEqual([])
  })
})

describe('claiming a coach', () => {
  it('links the sign-in and nothing else', () => {
    const { season, detail } = claimCoach(four, 'casey', 'casey@example.com')
    expect(detail).toBe('Casey signed in and claimed their coach')
    expect(season.coaches.map((c) => c.email)).toEqual([undefined, undefined, 'casey@example.com', undefined])
    expect(season.rounds).toBe(four.rounds)
  })

  it('is refused for a coach who is taken or an admin', () => {
    const season = alexAndBillie(four)
    expect(() => claimCoach(season, 'alex', 'x@example.com')).toThrow(/already linked/)
    expect(() => claimCoach(season, 'billie', 'x@example.com')).toThrow(/is an admin/)
    expect(() => claimCoach(season, 'nobody', 'x@example.com')).toThrow(CommandError)
  })
})

describe('resetting a sign-in', () => {
  const claimed = claimCoach(four, 'casey', 'casey@example.com').season

  it('takes it off, so the coach can be claimed again', () => {
    const { season, detail } = resetSignIn(claimed, 'casey')
    expect(detail).toBe("Casey's sign-in reset")
    expect(unclaimedCoaches([season]).map((c) => c.coachId)).toContain('casey')
    expect(() => resetSignIn(season, 'casey')).toThrow('Casey has no sign-in to reset.')
  })

  it('comes first when an admin links the same sign-in to someone else', () => {
    expect(() => updateCoach(claimed, 'drew', { email: ' Casey@Example.com ' })).toThrow('That sign-in is linked to Casey. Reset theirs first.')
    expect(updateCoach(claimed, 'casey', { email: 'casey@example.com' }).detail).toBe("Casey's sign-in linked")
  })
})
