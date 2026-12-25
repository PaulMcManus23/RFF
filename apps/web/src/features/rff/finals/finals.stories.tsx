import type { Meta, StoryObj } from '@storybook/react-vite'
import { pageStories } from '@/test-utils/page-stories'
import { FinalsPage } from '.'

const meta: Meta = { title: 'Season/Finals', ...pageStories }
export default meta
type Story = StoryObj

export const Finals: Story = {
  parameters: { path: '/finals' },
  render: () => <FinalsPage />,
}
