import type { Meta, StoryObj } from '@storybook/react-vite'
import { useAuthStore } from '@/stores/auth-store'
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
