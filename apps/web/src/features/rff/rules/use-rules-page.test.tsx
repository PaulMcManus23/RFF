import { createDemoGateway, demoByeSeason, demoSeason } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { describe, expect, it } from 'vitest'
import type { SeasonSettings } from '@/lib/rff/types'
import { useRulesPage } from './use-rules-page'

const ready = <T extends { ready: boolean }>(vm: T) => vm as Extract<T, { ready: true }>

async function rules(settings: Partial<SeasonSettings> = {}) {
  const r = await renderWithLeague(useRulesPage, {
    gateway: createDemoGateway({ settings: { ...demoSeason.settings, ...settings } }),
  })
  await expect.poll(() => r.result.current.ready).toBe(true)
  return Object.fromEntries(ready(r.result.current).items)
}

describe('rules page', () => {
  it("describes the lineup from the season's slots", async () => {
    expect((await rules()).Lineup).toBe('3 forwards, 3 midfielders, 1 tackler, 1 ruck, plus one emergency per position')
    expect((await rules({ slots: ['F', 'F', 'M', 'M', 'R', 'EF'] })).Lineup).toBe(
      '2 forwards, 2 midfielders, 1 ruck, plus emergencies at forward'
    )
    expect((await rules({ slots: ['F', 'M', 'T', 'R'] })).Lineup).toBe('1 forward, 1 midfielder, 1 tackler, 1 ruck')
  })

  it("explains the season's team scoring", async () => {
    expect((await rules({ teamScoring: 'best-of' }))['Team score']).toMatch(/highest scores count/)
    expect((await rules({ teamScoring: 'emergencies' })).Emergencies).toMatch(/only if a starter/)
  })

  it('explains emergencies for any position, and byes when there are some', async () => {
    const any = await rules({ slots: ['F', 'M', 'T', 'R', 'EA', 'EA'], teamScoring: 'emergencies' })
    expect(any.Lineup).toBe('1 forward, 1 midfielder, 1 tackler, 1 ruck, plus 2 emergencies for any position')
    expect(any.Emergencies).toMatch(/any position/)
    expect(any.Ladder).not.toMatch(/bye/)

    const r = await renderWithLeague(useRulesPage, { season: demoByeSeason() })
    await expect.poll(() => r.result.current.ready).toBe(true)
    expect(Object.fromEntries(ready(r.result.current).items).Ladder).toMatch(/^Win 4, draw 2, bye 4\./)
  })

  it("names the season's finals format and drawn-final rule", async () => {
    const top5 = await rules({ finalsFormat: 'top5', drawnFinal: 'points-for' })
    expect(top5.Finals).toBe('Top 5, McIntyre final five')
    expect(top5['Drawn final']).toMatch(/more points for/)
    expect((await rules()).Finals).toBe('Top 4, page playoff')
  })

  it('shows money in dollars and the prize split by place', async () => {
    const r = await rules({ prizeSplit: [0.6, 0.3, 0.1], entryFee: 125, sowAmount: 10 })
    expect(r.Entry).toBe('$125 per coach')
    expect(r['Score of the week']).toMatch(/^\$10 to/)
    expect(r['Prize split']).toBe('1st 60%, 2nd 30%, 3rd 10% of the pool after SOW')
  })
})
