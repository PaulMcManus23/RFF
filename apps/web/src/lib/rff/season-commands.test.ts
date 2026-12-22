import { describe, expect, it } from 'vitest'
import { demoSeason } from '@/test-fixtures/demo-season'
import { demoSetupSeason } from '@/test-fixtures/demo-draft'
import { addCoach, CommandError, createSeason, removeCoach, saveScores, saveSettings, setDraftOrder, setRoundLock, updateCoach } from './season-commands'

const setup = { ...demoSeason, status: 'setup' as const }

describe('season commands', () => {
  it('rejects a prize split that is not 100%', () => {
    expect(() => saveSettings(demoSeason, { ...demoSeason.settings, prizeSplit: [0.5, 0.3, 0.1] }, 'in-season')).toThrow(/90%/)
  })

  it('only changes coaches and draft order during setup', () => {
    expect(() => addCoach(demoSeason, 'Indy')).toThrow(CommandError)
    const { season } = addCoach(setup, 'Indy')
    expect(season.coaches.slice(-1)[0]).toMatchObject({ id: 'indy', draftPosition: 9 })
    expect(season.lists.indy).toEqual([])
    expect(() => addCoach(season, 'indy')).toThrow(/already/)
  })

  it('removes a coach while the season is set up, closing the gap in the draft order', () => {
    const before = demoSetupSeason()
    const [first, second] = [...before.coaches].sort((a, b) => a.draftPosition - b.draftPosition)
    expect(() => removeCoach({ ...before, status: 'in-season' }, first.id)).toThrow(CommandError)
    expect(() => removeCoach(before, 'nobody')).toThrow(/No such coach/)

    const { season, detail } = removeCoach(before, first.id)
    expect(season.coaches.map((c) => c.id)).not.toContain(first.id)
    expect(season.lists[first.id]).toBeUndefined()
    expect(season.coaches.find((c) => c.id === second.id)?.draftPosition).toBe(1)
    expect(season.coaches.map((c) => c.draftPosition).sort((a, b) => a - b)).toEqual(season.coaches.map((_, i) => i + 1))
    expect(detail).toBe(`${first.name} removed from ${before.season}`)
  })

  it('clears a fixture made with the removed coach in it', () => {
    const { season, detail } = removeCoach(setup, 'alex')
    expect(season.rounds).toEqual([])
    expect(detail).toMatch(/fixture was cleared/)
  })

  it("keeps a season's only admin", () => {
    const before = demoSetupSeason()
    const admin = { ...before, coaches: before.coaches.map((c) => ({ ...c, isAdmin: c.id === 'alex' })) }
    expect(() => removeCoach(admin, 'alex')).toThrow(/only admin/)
    const two = { ...admin, coaches: admin.coaches.map((c) => ({ ...c, isAdmin: c.isAdmin || c.id === 'billie' })) }
    expect(removeCoach(two, 'alex').season.coaches).toHaveLength(before.coaches.length - 1)
  })

  it('sets a full draft order', () => {
    const order = [...setup.coaches].reverse().map((c) => c.id)
    const { season } = setDraftOrder(setup, order)
    expect(season.coaches.find((c) => c.id === order[0])?.draftPosition).toBe(1)
    expect(() => setDraftOrder(setup, order.slice(1))).toThrow(/every coach/)
  })

  it('describes coach updates', () => {
    expect(updateCoach(demoSeason, 'gus', { paid: true }).detail).toBe('Gus marked paid')
  })

  it('saves scores only into open rounds', () => {
    expect(() => saveScores(demoSeason, 1, [])).toThrow(/locked/)
    const { season, action } = saveScores(demoSeason, 21, [{ match: 0, side: 'home', slot: 0, points: 99 }, { match: 0, side: 'away', slot: 1, dnp: true }])
    const m = season.rounds.find((r) => r.round === 21)!.matches[0]
    expect(m.homeLineup[0].points).toBe(99)
    expect(m.awayLineup[1].dnp).toBe(true)
    expect(action).toBe('ruling')
    expect(setRoundLock(season, 21, true).season.lockedRounds).toContain(21)
  })

  it('starts a new season with chosen coaches and no results', () => {
    const { season } = createSeason(demoSeason, {
      year: 2027, returningCoachIds: ['alex', 'billie'], newCoachNames: ['Indy'], copyRules: true, copyPlayers: false,
    })
    expect(season).toMatchObject({ season: 2027, status: 'setup', rounds: [], players: [] })
    expect(season.coaches.map((c) => c.name)).toEqual(['Alex', 'Billie', 'Indy'])
    expect(() => createSeason(demoSeason, { year: 2027, returningCoachIds: [], newCoachNames: ['Solo'], copyRules: true, copyPlayers: true })).toThrow(/two coaches/)
  })
})
