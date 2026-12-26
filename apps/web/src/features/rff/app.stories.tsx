import type { Meta, StoryObj } from '@storybook/react-vite'
import { pageStories } from '@/test-utils/page-stories'
import { screen } from 'storybook/test'
import { useSlowRequests } from '@/lib/league/slow-requests'
import { Toaster } from '@/components/ui/sonner'
import { WakingUpNotice } from '@/components/waking-up-notice'
import { HomePage } from './home'
import { LadderPage } from './ladder'

const meta: Meta = { title: 'App', ...pageStories }
export default meta
type Story = StoryObj

export const SeasonSwitcherMenu: Story = {
  name: 'Season switcher',
  parameters: { path: '/ladder', years: [2024, 2025, 2026] },
  render: () => <LadderPage />,
  play: async ({ canvas, userEvent }) => {
    // On a phone the sidebar is closed: open it first (it opens in a sheet outside the canvas).
    await canvas.findByRole('heading', { name: 'Ladder' })
    if (!canvas.queryByRole('button', { name: 'Switch season' }))
      await userEvent.click(canvas.getByRole('button', { name: 'Toggle Sidebar' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Switch season' }))
  },
}
export const PastSeason: Story = {
  name: 'Past season',
  parameters: { path: '/ladder', years: [2024, 2025, 2026], chosen: 2025 },
  render: () => <LadderPage />,
}
/** The app opening: it's working out whether to go to the draft or the ladder. */
export const Opening: Story = {
  parameters: { path: '/', opening: true },
  render: () => <HomePage />,
}
/** A cold start: the free database is waking up, so the first call is slow. */
export const WakingUp: Story = {
  name: 'Waking up',
  parameters: { path: '/ladder' },
  beforeEach: () => {
    useSlowRequests.setState({ slow: 1 })
    return () => useSlowRequests.setState({ slow: 0 })
  },
  render: () => (
    <>
      <LadderPage />
      <Toaster />
      <WakingUpNotice />
    </>
  ),
  play: async () => {
    await screen.findByText('Waking up RFF…')
  },
}
