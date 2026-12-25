import type { Meta, StoryObj } from '@storybook/react-vite'
import { pageStories } from '@/test-utils/page-stories'
import { HistoryPage } from '.'

const meta: Meta = { title: 'League/History', ...pageStories }
export default meta
type Story = StoryObj

export const History: Story = {
  parameters: { path: '/history' },
  render: () => <HistoryPage />,
}
