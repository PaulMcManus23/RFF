import { describe, expect, it } from 'vitest'
import { demoSeason } from '@/test-fixtures/demo-season'
import { CommandError } from './command'
import { idFor, leaguePeople, type LeaguePerson } from './people'
import { addCoach, createSeason } from './season-commands'
import type { Season } from './types'

// Mirrors api/tests/Rff.Domain.Tests/LeaguePeopleTests.cs.
// Robin coached in 2028 and sat out since; Alex was renamed Sam but keeps the id "alex".
const people: LeaguePerson[] = [
  { personId: 'alex', name: 'Sam', coachId: 'alex', lastSeason: 2026 },
  { personId: 'billie', name: 'Billie', coachId: 'billie', lastSeason: 2026 },
  { personId: 'robin', name: 'Robin', coachId: 'robin', lastSeason: 2024 },
]

const renamed: Season = {
  ...demoSeason,
  coaches: demoSeason.coaches.map((c) => (c.id === 'alex' ? { ...c, name: 'Sam' } : c)),
}
const next: Season = { ...renamed, season: 2027, status: 'setup' }

describe('league people', () => {
  it.each([
    ['Jo Smith', 'jo-smith'],
    ['  Jo-Smith. ', 'jo-smith'],
    ["Zoë O'Neil", 'zo-o-neil'],
    ['!!!', 'coach'],
  ])('makes the id of %j from letters and digits like the API', (name, id) => {
    expect(idFor(name)).toBe(id)
  })

  it('knows each person by their latest season', () => {
    const earlier: Season = {
      ...demoSeason,
      season: 2024,
      coaches: [
        { ...demoSeason.coaches[0], name: 'Alex' },
        { ...demoSeason.coaches[0], id: 'robin', personId: 'robin', name: 'Robin' },
      ],
    }
    const found = leaguePeople([next, earlier])
    expect(found.find((p) => p.personId === 'alex')).toEqual({ personId: 'alex', name: 'Sam', coachId: 'alex', lastSeason: 2027 })
    expect(found.find((p) => p.personId === 'robin')).toEqual({ personId: 'robin', name: 'Robin', coachId: 'robin', lastSeason: 2024 })
  })

  it('never gives a new coach an id someone has had', () => {
    // "Alex" is free as a name (Alex is Sam now) but not as an id.
    const { season } = addCoach(next, { name: 'Alex' }, people)
    expect(season.coaches.slice(-1)[0]).toMatchObject({ id: 'alex-2', personId: 'alex-2', name: 'Alex' })
    expect(new Set(season.coaches.map((c) => c.id)).size).toBe(season.coaches.length)
    expect(season.lists['alex-2']).toEqual([])
    expect(season.lists.alex).toBe(next.lists.alex)
  })

  it("won't give a new coach a former coach's name", () => {
    expect(() => addCoach(next, { name: 'robin' }, people)).toThrow(
      'Robin has coached before (2024): add them as a former coach, or use another name.'
    )
  })

  it('brings a former coach back as the same person', () => {
    const result = addCoach(next, { personId: 'robin' }, people)
    expect(result.season.coaches.slice(-1)[0]).toMatchObject({ id: 'robin', personId: 'robin', name: 'Robin', draftPosition: 9 })
    expect(result.detail).toBe('Robin rejoins 2027')
    expect(() => addCoach(result.season, { personId: 'robin' }, people)).toThrow('Robin is already in 2027.')
    expect(() => addCoach(next, { personId: 'nobody' }, people)).toThrow(CommandError)
  })

  it("gives a former coach a free id when their old one is someone else's", () => {
    const bill = { personId: 'old-billie', name: 'Bill', coachId: 'billie', lastSeason: 2023 }
    const { season } = addCoach(next, { personId: 'old-billie' }, [...people, bill])
    expect(season.coaches.slice(-1)[0]).toMatchObject({ id: 'bill', personId: 'old-billie' })
  })

  it('starts a season with former coaches back and new ones on free ids', () => {
    const input = {
      year: 2027, returningCoachIds: ['alex', 'billie'], newCoachNames: ['Alex', 'Jordan'],
      formerPersonIds: ['robin'], copyRules: true, copyPlayers: false,
    }
    const { season } = createSeason(renamed, input, people)
    expect(season.coaches.map((c) => c.id)).toEqual(['alex', 'billie', 'robin', 'alex-2', 'jordan'])
    expect(season.coaches[2].personId).toBe('robin')
    expect(season.coaches.map((c) => c.draftPosition)).toEqual([1, 2, 3, 4, 5])
    expect(() => createSeason(renamed, { ...input, newCoachNames: ['Robin'], formerPersonIds: [] }, people)).toThrow(/coached before/)
    expect(() => createSeason(renamed, { ...input, newCoachNames: ['Jordan', 'jordan'] }, people)).toThrow(/Two coaches/)
  })
})
