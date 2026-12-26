import type { Meta, StoryObj } from '@storybook/react-vite'
import { pageStories } from '@/test-utils/page-stories'
import { demoSetupSeason } from '@/test-fixtures/demo-draft'
import { demoSeason } from '@/test-fixtures/demo-season'
import { makeFixture } from '@/lib/rff/fixture'
import { screen } from 'storybook/test'
import { AdminCoachesPage } from './coaches'
import { formerCoaches } from '@/test-fixtures/former-coaches'

const meta: Meta = { title: 'Admin/Coaches', ...pageStories }
export default meta
type Story = StoryObj

export const AdminCoaches: Story = {
  parameters: { path: '/admin/coaches' },
  name: 'Coaches',
  render: () => <AdminCoachesPage />,
}
export const AdminCoachesAddDialog: Story = {
  name: 'Add dialog',
  parameters: { path: '/admin/coaches', season: demoSetupSeason(), people: formerCoaches },
  render: () => <AdminCoachesPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: /Add coach/ }))
  },
}
export const AdminCoachesRenameDialog: Story = {
  name: 'Rename dialog',
  parameters: { path: '/admin/coaches' },
  render: () => <AdminCoachesPage />,
  play: async ({ canvas, userEvent }) => {
    const [first] = await canvas.findAllByRole('button', { name: /^Actions for / })
    await userEvent.click(first)
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }))
  },
}
export const AdminCoachesResetSignInDialog: Story = {
  name: 'Reset sign-in dialog',
  parameters: {
    path: '/admin/coaches',
    season: { ...demoSeason, coaches: demoSeason.coaches.map((c, i) => (i < 3 ? { ...c, email: `${c.id}@example.com` } : c)) },
  },
  render: () => <AdminCoachesPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Actions for Billie' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Reset sign-in' }))
  },
}
export const AdminCoachesRemoveDialog: Story = {
  name: 'Remove dialog',
  // While the season is set up, after the fixture was made: removing a coach clears it.
  parameters: { path: '/admin/coaches', season: makeFixture(demoSetupSeason(), 14).season },
  render: () => <AdminCoachesPage />,
  play: async ({ canvas, userEvent }) => {
    const [first] = await canvas.findAllByRole('button', { name: /^Actions for / })
    await userEvent.click(first)
    await userEvent.click(await screen.findByRole('menuitem', { name: /^Remove from / }))
  },
}
