import type { Meta, StoryObj } from '@storybook/react-vite'
import { pageStories } from '@/test-utils/page-stories'
import { screen } from 'storybook/test'
import { ListsPage } from '.'

const meta: Meta = { title: 'Coaches/Lists', ...pageStories }
export default meta
type Story = StoryObj

export const Lists: Story = {
  parameters: { path: '/lists' },
  render: () => <ListsPage />,
}
export const ListsAvailable: Story = {
  name: 'Available players',
  parameters: { path: '/lists' },
  render: () => <ListsPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('tab', { name: 'Available' }))
    await userEvent.click(await canvas.findByRole('button', { name: 'Best first: ruck' }))
  },
}
export const ListsDelistDialog: Story = {
  parameters: { path: '/lists' },
  name: 'Delist dialog',
  render: () => <ListsPage />,
  play: async ({ canvas, userEvent }) => {
    const [first] = await canvas.findAllByRole('button', { name: /^Delist / })
    await userEvent.click(first)
    const options = await screen.findAllByRole('option')
    await userEvent.click(options[2])
  },
}
