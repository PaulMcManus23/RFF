import type { Meta, StoryObj } from '@storybook/react-vite'
import { pageStories } from '@/test-utils/page-stories'
import { MoneyPage } from '.'

const meta: Meta = { title: 'Coaches/Money', ...pageStories }
export default meta
type Story = StoryObj

export const Money: Story = {
  parameters: { path: '/money' },
  render: () => <MoneyPage />,
}
