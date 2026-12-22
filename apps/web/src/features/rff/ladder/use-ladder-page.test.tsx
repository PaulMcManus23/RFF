import { createDemoGateway, demoSeason } from '@/test-fixtures/demo-season'
import { renderWithLeague } from '@/test-utils/league'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'
import { ladderText } from '@/lib/rff/share-text'
import type { Round, Season } from '@/lib/rff/types'
import { useLadderPage } from './use-ladder-page'

async function render(overrides: Partial<Season>) {
  const r = await renderWithLeague(useLadderPage, { gateway: createDemoGateway(overrides) })
  await expect.poll(() => r.result.current.state).toBe('ready')
  const vm = r.result.current
  if (vm.state !== 'ready') throw new Error(vm.state)
  return vm
}

const regular = demoSeason.rounds.filter((r) => r.stage === 'regular')
const finals = demoSeason.rounds.filter((r) => r.stage !== 'regular')
/** Every home-and-away game with a result: the demo's unscored last round plays like round 14. */
const regularPlayed: Round[] = regular.map((r) =>
  r === regular.slice(-1)[0] ? { ...r, matches: regular.find((x) => x.round === 14)!.matches } : r
)

describe('ladder page', () => {
  it('shows neither premiers nor minor premiers mid-season', async () => {
    // The whole fixture is there from the start; rounds 11 on have no scores yet.
    const unscored = regular.map((r) =>
      r.round > 10 ? { ...r, matches: r.matches.map((m) => ({ ...m, homeLineup: [], awayLineup: [] })) } : r
    )
    const vm = await render({ status: 'in-season', rounds: unscored })
    expect(vm.stats.premiers).toBeNull()
    expect(vm.stats.minor).toBeNull()
  })

  it('names the minor premiers once every regular-season game has a result', async () => {
    expect((await render({ rounds: regular })).stats.minor).toBeNull()
    const vm = await render({ status: 'finals', rounds: regularPlayed })
    expect(vm.stats.minor?.value).toBe(vm.rows[0].coach.name)
    expect(vm.stats.premiers).toBeNull()
    // Once the finals start, the home-and-away season is over even if a game was never scored.
    const week1 = finals.find((r) => r.stage === 'finals1')!
    expect((await render({ status: 'finals', rounds: [...regular, week1] })).stats.minor).not.toBeNull()
  })

  it('names the premiers once the grand final is played', async () => {
    const grand = finals.find((r) => r.stage === 'grand')!
    const vm = await render({ status: 'complete', rounds: [...regularPlayed, ...finals] })
    expect(vm.stats.premiers?.detail).toMatch(new RegExp(`in the ${grand.name}$`))
    const unplayed = { ...grand, matches: grand.matches.map((m) => ({ ...m, homeLineup: [], awayLineup: [] })) }
    const waiting = await render({ status: 'finals', rounds: [...regularPlayed, ...finals.filter((r) => r !== grand), unplayed] })
    expect(waiting.stats.premiers).toBeNull()
  })

  it("draws the finals line and ladder points from the season's settings", async () => {
    const vm = await render({ settings: { ...demoSeason.settings, finalsFormat: 'top5', pointsWin: 4, pointsDraw: 2 } })
    expect(vm.description).toMatch(/top 5 make the finals$/)
    expect(vm.rows.findIndex((r) => r.cutLine)).toBe(4)
    expect(vm.standingsNote).toBe('Win 4, draw 2. Level on points goes to points for.')
  })

  it('copies the ladder for the chat', async () => {
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    const success = vi.spyOn(toast, 'success')
    const vm = await render({})
    await vm.copy()
    expect(write).toHaveBeenCalledWith(ladderText(demoSeason))
    expect(success).toHaveBeenLastCalledWith('Ladder copied. Paste it into the chat.')
  })

  it('says when the browser won’t copy', async () => {
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'))
    const error = vi.spyOn(toast, 'error')
    const vm = await render({})
    await vm.copy()
    expect(error).toHaveBeenLastCalledWith("Couldn't copy. Your browser may not allow it here.")
  })
})
