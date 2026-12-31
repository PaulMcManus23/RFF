import '@/styles/index.css'
import { demoSetupSeason } from '@/test-fixtures/demo-draft'
import { createDemoGateway } from '@/test-fixtures/demo-season'
import { renderViewWithLeague } from '@/test-utils/league'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { useAuthStore } from '@/stores/auth-store'
import { useJottingOutbox } from '@/stores/jotting-outbox-store'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useDraftPage } from '../use-draft-page'
import { Planning } from './planning'

/** What the draft page shows before the draft opens. */
function BeforeTheDraft() {
  const vm = useDraftPage()
  if (!vm.ready || !vm.planning) return null
  return (
    <Planning
      season={vm.season}
      players={vm.planning.players}
      personal={vm.personal}
      onChoose={vm.confirm.choose}
    />
  )
}

async function render(coachId = 'alex') {
  useAuthStore.setState({
    session: { coachId, name: coachId, isAdmin: true, token: 'test' },
  })
  const screen = await renderViewWithLeague(
    <TooltipProvider>
      <BeforeTheDraft />
    </TooltipProvider>,
    { gateway: createDemoGateway(demoSetupSeason()) }
  )
  await expect.element(screen.getByLabelText('Search player')).toBeVisible()
  return screen
}

describe('Planning', () => {
  beforeEach(() => {
    sessionStorage.removeItem('rff.jotting-outbox')
    useJottingOutbox.setState({ boxes: {} })
  })
  // Vitest's own size.
  afterEach(() => page.viewport(414, 896))

  it('puts the wish list to the right of the players on a wide screen', async () => {
    await page.viewport(1440, 900)
    const screen = await render()
    const wishes = screen.getByText('Star players to add them here.')
    await expect.element(wishes).toBeVisible()
    expect(screen.getByRole('tab').elements()).toHaveLength(0)

    const search = screen.getByLabelText('Search player')
    expect(wishes.element().getBoundingClientRect().left).toBeGreaterThan(
      search.element().getBoundingClientRect().right
    )
    await userEvent.click(
      screen.getByRole('button', { name: /^Wish list: / }).first()
    )
    await expect.element(screen.getByText('1 player.')).toBeVisible()
  })

  it('gives each a tab on a phone, and keeps the search when the tab changes', async () => {
    await page.viewport(390, 844)
    const screen = await render()
    const search = screen.getByLabelText('Search player')
    await userEvent.fill(search, 'collins')
    await userEvent.click(
      screen.getByRole('button', { name: /^Wish list: / }).first()
    )

    await userEvent.click(screen.getByRole('tab', { name: 'Wish list (1)' }))
    await expect.element(screen.getByText('1 player.')).toBeVisible()
    await expect.element(search).not.toBeVisible()

    await userEvent.click(screen.getByRole('tab', { name: 'Players' }))
    await expect.element(search).toBeVisible()
    await expect.element(search).toHaveValue('collins')
    await expect.element(screen.getByText('1 player.')).not.toBeVisible()
  })

  it('shows only the players to someone who isn’t coaching', async () => {
    const screen = await render('nobody')
    expect(screen.getByRole('tab').elements()).toHaveLength(0)
    expect(
      screen.getByRole('button', { name: /^Wish list: / }).elements()
    ).toHaveLength(0)
  })
})
