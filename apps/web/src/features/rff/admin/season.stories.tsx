import type { Meta, StoryObj } from '@storybook/react-vite'
import { pageStories } from '@/test-utils/page-stories'
import { demoStatsSeason } from '@/test-fixtures/demo-season'
import { AdminSeasonPage } from './season'
import { formerCoaches } from '@/test-fixtures/former-coaches'

const meta: Meta = { title: 'Admin/Season setup', ...pageStories }
export default meta
type Story = StoryObj

export const AdminSeason: Story = {
  parameters: { path: '/admin' },
  name: 'Season setup',
  render: () => <AdminSeasonPage />,
}
export const SeasonSetupWithStats: Story = {
  name: 'With stats',
  // Before the season starts, so player scoring can still change.
  parameters: { path: '/admin', season: { ...demoStatsSeason(), status: 'setup' } },
  render: () => <AdminSeasonPage />,
}
export const AdminNewSeasonDialog: Story = {
  parameters: { path: '/admin', people: formerCoaches },
  name: 'New season dialog',
  render: () => <AdminSeasonPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole('button', { name: /Start 2027/ })
    )
  },
}
