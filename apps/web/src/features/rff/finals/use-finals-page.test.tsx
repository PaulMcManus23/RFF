import { demoSeason } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { describe, expect, it } from 'vitest'
import type { Season } from '@/lib/rff/types'
import { useFinalsPage } from './use-finals-page'

const ready = (vm: ReturnType<typeof useFinalsPage>) => {
  if (vm.state !== 'ready') throw new Error(`not ready: ${vm.state}`)
  return vm
}

/** The demo season played as a top 5: its week 1 games stand in for both finals weeks. */
function topFive(): Partial<Season> {
  const wk1 = demoSeason.rounds.find((r) => r.stage === 'finals1')!
  const rounds = demoSeason.rounds.flatMap((r) =>
    r.stage === 'finals1'
      ? [
          r,
          {
            ...wk1,
            round: wk1.round + 0.5,
            stage: 'finals2' as const,
            name: 'Finals week 2',
          },
        ]
      : [r]
  )
  return { settings: { ...demoSeason.settings, finalsFormat: 'top5' }, rounds }
}

describe('finals page', () => {
  it('shows the top 4 page playoff in three columns', async () => {
    const { result } = await renderWithLeague(useFinalsPage)
    await expect.poll(() => result.current.state).toBe('ready')
    const vm = ready(result.current)
    expect(vm.sections.map((s) => s.title)).toEqual([
      'Week 1',
      'Preliminary final',
      'Enchilada Bowl',
    ])
    expect(vm.qualifiers).toHaveLength(4)
    expect(vm.sections[0].games[0].note).toBe(
      '1st v 2nd: winner straight to the Enchilada Bowl'
    )
  })

  it('shows a top 5 with a second finals week and five qualifiers', async () => {
    const { result } = await renderWithLeague(useFinalsPage, {
      season: topFive(),
    })
    await expect.poll(() => result.current.state).toBe('ready')
    const vm = ready(result.current)
    expect(vm.description).toMatch(/^Top 5/)
    expect(vm.sections.map((s) => s.title)).toEqual([
      'Week 1',
      'Week 2',
      'Preliminary final',
      'Enchilada Bowl',
    ])
    expect(vm.sections[1].games.map((g) => g.note)).toEqual([
      '1st v winner of 2v3: winner straight to the Enchilada Bowl',
      'Loser of 2v3 v winner of 4v5: loser is out',
    ])
    expect(vm.qualifiers).toHaveLength(5)
  })
})
