import type { Meta, StoryObj } from '@storybook/react-vite'
import { pageStories } from '@/test-utils/page-stories'
import { AdminActivityPage } from './activity'

const meta: Meta = { title: 'Admin/Activity log', ...pageStories }
export default meta
type Story = StoryObj

export const AdminActivity: Story = {
  parameters: { path: '/admin/activity' },
  name: 'Activity log',
  render: () => <AdminActivityPage />,
}
