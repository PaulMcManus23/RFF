import type { Meta, StoryObj } from '@storybook/react-vite'
import { pageStories } from '@/test-utils/page-stories'
import { screen } from 'storybook/test'
import { AdminPlayersPage } from './players'

const meta: Meta = { title: 'Admin/AFL players', ...pageStories }
export default meta
type Story = StoryObj

export const AdminPlayers: Story = {
  parameters: { path: '/admin/players' },
  name: 'AFL players',
  render: () => <AdminPlayersPage />,
}
export const AdminImportDialog: Story = {
  parameters: { path: '/admin/players' },
  name: 'Import dialog',
  render: () => <AdminPlayersPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole('button', { name: /Import club lists/ })
    )
    const box = await screen.findByLabelText('Club lists')
    await userEvent.click(box)
    await userEvent.paste(
      'player,club\nNick Smith, COL\nMax Jones (Melbourne)\nSam Lee\tGold Coast\nTom Nobody, Nowhere'
    )
  },
}
export const AdminFetchPlayersDialog: Story = {
  parameters: { path: '/admin/players' },
  name: 'Fetch players dialog',
  render: () => <AdminPlayersPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole('button', { name: /Import club lists/ })
    )
    await userEvent.click(
      await screen.findByRole('button', { name: /Fetch from the AFL/ })
    )
  },
}
export const AdminPlayerStatsDialog: Story = {
  parameters: { path: '/admin/players' },
  name: 'Player stats dialog',
  render: () => <AdminPlayersPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole('button', { name: /Player stats/ })
    )
  },
}
