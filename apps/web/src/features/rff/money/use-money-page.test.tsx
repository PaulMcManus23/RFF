import { createDemoGateway, demoSeason } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { describe, expect, it } from 'vitest'
import { money } from '@/lib/rff/money'
import { useMoneyPage } from './use-money-page'

const ready = <T extends { ready: boolean }>(vm: T) => vm as Extract<T, { ready: true }>

async function render(overrides = {}) {
  const r = await renderWithLeague(useMoneyPage, { gateway: createDemoGateway(overrides) })
  await expect.poll(() => r.result.current.ready).toBe(true)
  return ready(r.result.current)
}

describe('money page', () => {
  it('works out the pool and prizes from the season settings', async () => {
    const vm = await render()
    const n = demoSeason.coaches.length
    expect(vm.stats.map((s) => s.title)).toEqual(['Pool', 'Score of the week', 'Prize pool', 'Prizes'])
    expect(vm.stats[0]).toMatchObject({ value: `$${(n * 125).toLocaleString('en-AU')}`, detail: `${n} coaches × $125` })
    expect(vm.stats[2].detail).toBe('60% / 30% / 10%')
    expect(vm.stats[3].detail).toBe('1st · 2nd · 3rd')
  })

  it('names as many prizes as the split has', async () => {
    const vm = await render({ settings: { ...demoSeason.settings, prizeSplit: [0.5, 0.25, 0.15, 0.1] } })
    expect(vm.stats[3].detail).toBe('1st · 2nd · 3rd · 4th')
  })

  it('lists each coach, flagging who owes the league', async () => {
    const vm = await render()
    const m = money(demoSeason)
    expect(vm.rows).toHaveLength(demoSeason.coaches.length)
    vm.rows.forEach((row, i) => {
      const r = m.rows[i]
      expect(row.id).toBe(r.coach.id)
      expect(row.owing).toBe(r.balance < 0)
      expect(row.prize).toBe(r.prize ? `$${r.prize.toLocaleString('en-AU')}` : '—')
      expect(row.paid).toBe(r.coach.paid ? 'Paid' : 'Owing')
    })
  })
})
