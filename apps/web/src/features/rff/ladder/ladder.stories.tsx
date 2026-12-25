import type { Meta, StoryObj } from '@storybook/react-vite'
import { pageStories } from '@/test-utils/page-stories'
import { demoSetupSeason } from '@/test-fixtures/demo-draft'
import { demoByeSeason } from '@/test-fixtures/demo-season'
import { LadderPage } from '.'

const meta: Meta = { title: 'Season/Ladder', ...pageStories }
export default meta
type Story = StoryObj

export const Ladder: Story = {
  parameters: { path: '/' },
  render: () => <LadderPage />,
}
export const LadderBeforeTheSeason: Story = {
  name: 'Before the season',
  parameters: { path: '/', season: demoSetupSeason() },
  render: () => <LadderPage />,
}
export const LadderWithByes: Story = {
  name: 'With byes',
  parameters: { path: '/', season: demoByeSeason() },
  render: () => <LadderPage />,
}
