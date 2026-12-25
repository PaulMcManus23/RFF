import type { Meta, StoryObj } from '@storybook/react-vite'
import { pageStories } from '@/test-utils/page-stories'
import { RulesPage } from '.'

const meta: Meta = { title: 'League/Rules', ...pageStories }
export default meta
type Story = StoryObj

export const Rules: Story = {
  parameters: { path: '/rules' },
  render: () => <RulesPage />,
}
