import type { Meta, StoryObj } from '@storybook/react-vite'
import { screen } from 'storybook/test'
import { useAuthStore } from '@/stores/auth-store'
import { AdminActivityPage } from './admin/activity'
import { AdminCoachesPage } from './admin/coaches'
import { AdminPlayersPage } from './admin/players'
import { AdminSeasonPage } from './admin/season'
import { ScoresPage } from './scores'
import { DraftPage } from './draft'
import { FinalsPage } from './finals'
import { HistoryPage } from './history'
import { LadderPage } from './ladder'
import { ListsPage } from './lists'
import { MoneyPage } from './money'
import { MyTeamPage } from './my-team'
import { RulesPage } from './rules'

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

export const Ladder: Story = { render: () => <LadderPage /> }
export const Finals: Story = { render: () => <FinalsPage /> }
export const Draft: Story = { render: () => <DraftPage /> }
export const MyTeam: Story = { render: () => <MyTeamPage /> }
export const Lists: Story = { render: () => <ListsPage /> }
export const Money: Story = { render: () => <MoneyPage /> }
export const History: Story = { render: () => <HistoryPage /> }
export const Rules: Story = { render: () => <RulesPage /> }
export const Scores: Story = { render: () => <ScoresPage /> }

export const ListsDelistDialog: Story = {
  name: 'Lists delist dialog',
  render: () => <ListsPage />,
  play: async ({ canvas, userEvent }) => {
    const [first] = await canvas.findAllByRole('button', { name: /^Delist / })
    await userEvent.click(first)
    const options = await screen.findAllByRole('option')
    await userEvent.click(options[2])
  },
}

export const AdminSeason: Story = { name: 'Admin season setup', render: () => <AdminSeasonPage /> }
export const AdminNewSeasonDialog: Story = {
  name: 'Admin new season dialog',
  render: () => <AdminSeasonPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: /Start 2027/ }))
  },
}
export const AdminCoaches: Story = { name: 'Admin coaches', render: () => <AdminCoachesPage /> }
export const AdminPlayers: Story = { name: 'Admin AFL players', render: () => <AdminPlayersPage /> }
export const AdminImportDialog: Story = {
  name: 'Admin import dialog',
  render: () => <AdminPlayersPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: /Import club lists/ }))
    const box = await screen.findByLabelText('Club lists')
    await userEvent.click(box)
    await userEvent.paste('player,club\nNick Smith, COL\nMax Jones (Melbourne)\nSam Lee\tGold Coast\nTom Nobody, Nowhere')
  },
}
export const AdminActivity: Story = { name: 'Admin activity log', render: () => <AdminActivityPage /> }
