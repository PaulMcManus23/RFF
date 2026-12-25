import type { Meta, StoryObj } from '@storybook/react-vite'
import { pageStories } from '@/test-utils/page-stories'
import { demoByeSeason } from '@/test-fixtures/demo-season'
import { RoundsPage } from '.'

const meta: Meta = { title: 'Season/Rounds', ...pageStories }
export default meta
type Story = StoryObj

export const Rounds: Story = {
  parameters: { path: '/rounds' },
  render: () => <RoundsPage />,
}
export const RoundWithByes: Story = {
  name: 'With byes',
  parameters: { path: '/rounds', season: demoByeSeason() },
  render: () => <RoundsPage />,
}
