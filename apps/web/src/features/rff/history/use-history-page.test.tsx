import { createDemoGateway, demoSeason } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { describe, expect, it } from 'vitest'
import type { Season } from '@/lib/rff/types'
import { useHistoryPage } from './use-history-page'

const ready = <T extends { ready: boolean }>(vm: T) => vm as Extract<T, { ready: true }>

async function render(overrides: Partial<Season> = {}) {
  const r = await renderWithLeague(useHistoryPage, { gateway: createDemoGateway(overrides) })
  await expect.poll(() => r.result.current.ready).toBe(true)
  return ready(r.result.current)
}

const roll = [
  { year: 2020, winner: 'Alex', runnerUp: 'Billie' },
  { year: 2022, winner: 'Casey', runnerUp: null },
  { year: 2021, winner: 'Alex', runnerUp: 'Casey' },
]

describe('history page', () => {
  it('counts premierships, most first, with bars scaled to the most', async () => {
    const vm = await render({ honourRoll: roll })
    expect(vm.premierships).toEqual([
      { name: 'Alex', count: 2, width: '100%' },
      { name: 'Casey', count: 1, width: '50%' },
    ])
  })

  it('lists the honour roll newest first', async () => {
    const vm = await render({ honourRoll: roll })
    expect(vm.roll.map((h) => [h.year, h.winner, h.runnerUp])).toEqual([
      [2022, 'Casey', '—'],
      [2021, 'Alex', 'Casey'],
      [2020, 'Alex', 'Billie'],
    ])
  })

  it("names the league's own grand final, from the earliest year", async () => {
    const grand = demoSeason.rounds.find((r) => r.stage === 'grand')!
    expect((await render({ honourRoll: roll })).description).toBe(`${grand.name} winners since 2020.`)
    const noFinals = demoSeason.rounds.filter((r) => r.stage === 'regular')
    expect((await render({ honourRoll: roll, rounds: noFinals })).description).toBe('Grand final winners since 2020.')
    expect((await render({ honourRoll: [] })).description).toBe('No premiers recorded yet.')
  })

  it('shows the 15 highest scores, ranked', async () => {
    const records = Array.from({ length: 20 }, (_, i) => ({ round: '3', year: 2020, coach: 'Alex', score: 300 - i }))
    const vm = await render({ records })
    expect(vm.records).toHaveLength(15)
    expect(vm.records[0]).toMatchObject({ rank: 1, score: 300 })
    expect(vm.records[14]).toMatchObject({ rank: 15, score: 286 })
  })
})
