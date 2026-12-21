import { demoDraftSeason, demoSetupSeason } from '@/test-fixtures/demo-draft'
import { demoStatsSeason } from '@/test-fixtures/demo-season'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { screen } from 'storybook/test'
import { useAuthStore } from '@/stores/auth-store'
import { AdminActivityPage } from './admin/activity'
import { AdminCoachesPage } from './admin/coaches'
import { AdminPlayersPage } from './admin/players'
import { AdminSeasonPage } from './admin/season'
import { DraftPage } from './draft'
import { FinalsPage } from './finals'
import { HistoryPage } from './history'
import { LadderPage } from './ladder'
import { ListsPage } from './lists'
import { MoneyPage } from './money'
import { MyTeamPage } from './my-team'
import { RulesPage } from './rules'
import { RoundsPage } from './rounds'
import { ScoresPage } from './scores'

// Full pages rendered against the fictional demo season (see .storybook/preview.tsx).
const meta: Meta = {
  title: 'RFF/Pages',
  parameters: { layout: 'fullscreen', app: true },
  beforeEach: () => {
    useAuthStore.setState({
      session: { coachId: 'alex', name: 'Alex', isAdmin: true, token: 'story' },
    })
  },
}
export default meta
type Story = StoryObj

export const Ladder: Story = {
  parameters: { path: '/' },
  render: () => <LadderPage />,
}
export const PastSeason: Story = {
  name: 'Past season',
  parameters: { path: '/', years: [2024, 2025, 2026], chosen: 2025 },
  render: () => <LadderPage />,
}
export const SeasonSwitcherMenu: Story = {
  name: 'Season switcher menu',
  parameters: { path: '/', years: [2024, 2025, 2026] },
  render: () => <LadderPage />,
  play: async ({ canvas, userEvent }) => {
    // On a phone the sidebar is closed: open it first (it opens in a sheet outside the canvas).
    await canvas.findByRole('heading', { name: 'Ladder' })
    if (!canvas.queryByRole('button', { name: 'Switch season' }))
      await userEvent.click(canvas.getByRole('button', { name: 'Toggle Sidebar' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Switch season' }))
  },
}
export const LadderBeforeTheSeason: Story = {
  name: 'Ladder before the season',
  parameters: { path: '/', season: demoSetupSeason() },
  render: () => <LadderPage />,
}
export const Rounds: Story = {
  parameters: { path: '/rounds' },
  render: () => <RoundsPage />,
}
export const Finals: Story = {
  parameters: { path: '/finals' },
  render: () => <FinalsPage />,
}
export const Draft: Story = {
  parameters: { path: '/draft' },
  render: () => <DraftPage />,
}
export const DraftBeforeItOpens: Story = {
  name: 'Draft before it opens',
  parameters: { path: '/draft', season: demoSetupSeason() },
  render: () => <DraftPage />,
}
export const DraftLive: Story = {
  name: 'Draft live',
  parameters: { path: '/draft', season: demoDraftSeason(13) },
  render: () => <DraftPage />,
}
export const DraftPickDialog: Story = {
  name: 'Draft pick dialog',
  parameters: { path: '/draft', season: demoDraftSeason(13) },
  render: () => <DraftPage />,
  play: async ({ canvas, userEvent }) => {
    const [first] = await canvas.findAllByRole('button', { name: /^Draft / })
    await userEvent.click(first)
  },
}
export const MyTeam: Story = {
  parameters: { path: '/my-team' },
  render: () => <MyTeamPage />,
}
export const ScoresWithStats: Story = {
  name: 'Scores with stats',
  parameters: { path: '/scores', season: demoStatsSeason() },
  render: () => <ScoresPage />,
}
export const SeasonSetupWithStats: Story = {
  name: 'Season setup with stats',
  // Before the season starts, so player scoring can still change.
  parameters: { path: '/admin', season: { ...demoStatsSeason(), status: 'setup' } },
  render: () => <AdminSeasonPage />,
}
export const Lists: Story = {
  parameters: { path: '/lists' },
  render: () => <ListsPage />,
}
export const Money: Story = {
  parameters: { path: '/money' },
  render: () => <MoneyPage />,
}
export const History: Story = {
  parameters: { path: '/history' },
  render: () => <HistoryPage />,
}
export const Rules: Story = {
  parameters: { path: '/rules' },
  render: () => <RulesPage />,
}
export const Scores: Story = {
  parameters: { path: '/scores' },
  render: () => <ScoresPage />,
}

export const ListsDelistDialog: Story = {
  parameters: { path: '/lists' },
  name: 'Lists delist dialog',
  render: () => <ListsPage />,
  play: async ({ canvas, userEvent }) => {
    const [first] = await canvas.findAllByRole('button', { name: /^Delist / })
    await userEvent.click(first)
    const options = await screen.findAllByRole('option')
    await userEvent.click(options[2])
  },
}

export const AdminSeason: Story = {
  parameters: { path: '/admin' },
  name: 'Admin season setup',
  render: () => <AdminSeasonPage />,
}
export const AdminNewSeasonDialog: Story = {
  parameters: { path: '/admin' },
  name: 'Admin new season dialog',
  render: () => <AdminSeasonPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole('button', { name: /Start 2027/ })
    )
  },
}
export const AdminCoaches: Story = {
  parameters: { path: '/admin/coaches' },
  name: 'Admin coaches',
  render: () => <AdminCoachesPage />,
}
export const AdminPlayers: Story = {
  parameters: { path: '/admin/players' },
  name: 'Admin AFL players',
  render: () => <AdminPlayersPage />,
}
export const AdminImportDialog: Story = {
  parameters: { path: '/admin/players' },
  name: 'Admin import dialog',
  render: () => <AdminPlayersPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole('button', { name: /Import club lists/ })
    )
    const box = await screen.findByLabelText('Club lists')
    await userEvent.click(box)
    await userEvent.paste(
      'player,club\nNick Smith, COL\nMax Jones (Melbourne)\nSam Lee\tGold Coast\nTom Nobody, Nowhere'
    )
  },
}
export const AdminActivity: Story = {
  parameters: { path: '/admin/activity' },
  name: 'Admin activity log',
  render: () => <AdminActivityPage />,
}
