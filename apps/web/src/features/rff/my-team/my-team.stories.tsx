import type { Meta, StoryObj } from '@storybook/react-vite'
import { pageStories } from '@/test-utils/page-stories'
import { screen } from 'storybook/test'
import { useAuthStore } from '@/stores/auth-store'
import { demoMidSeason } from '@/test-fixtures/demo-season'
import { MyTeamPage } from '.'

const meta: Meta = { title: 'Coaches/My team', ...pageStories }
export default meta
type Story = StoryObj

export const MyTeam: Story = {
  parameters: { path: '/my-team' },
  render: () => <MyTeamPage />,
}
/** A coach (not an admin) sees only their own team. */
export const MyTeamAsCoach: Story = {
  name: 'As a coach',
  parameters: { path: '/my-team' },
  beforeEach: () => {
    useAuthStore.setState({ session: { coachId: 'alex', name: 'Alex', isAdmin: false, token: 'story' } })
  },
  render: () => <MyTeamPage />,
}
const midSeason = { path: '/my-team', season: demoMidSeason() }
/** Rounds to come: a coach steps through them. Four AFL clubs have a bye in this one. */
export const MyTeamRoundToCome: Story = {
  ...MyTeamAsCoach,
  name: 'Round to come, with byes',
  parameters: midSeason,
}
/** Who can be picked: points a game at the position, best first, and players with a bye last. */
export const MyTeamPlayersMenu: Story = {
  ...MyTeamRoundToCome,
  name: 'Players menu',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('combobox', { name: 'Midfield 1' }))
    await screen.findByRole('listbox')
  },
}
/** The rounds, with the ones already named. */
export const MyTeamRoundsMenu: Story = {
  ...MyTeamRoundToCome,
  name: 'Rounds menu',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('combobox', { name: 'Round' }))
    await screen.findByRole('listbox')
  },
}
/** Going to another round with picks that haven't been saved. */
export const MyTeamUnsavedDialog: Story = {
  ...MyTeamRoundToCome,
  name: 'Unsaved dialog',
  parameters: { ...midSeason, path: '/my-team?round=14' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('combobox', { name: 'Emergency forward' }))
    await userEvent.click((await screen.findAllByRole('option')).find((o) => o.ariaSelected !== 'true' && !o.hasAttribute('data-disabled'))!)
    await userEvent.click(await canvas.findByRole('button', { name: 'Next round' }))
    await screen.findByRole('alertdialog')
  },
}
/** An admin naming another coach's team. */
export const MyTeamOtherCoach: Story = {
  name: 'Another coach',
  parameters: { path: '/my-team' },
  render: () => <MyTeamPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('combobox', { name: 'Coach' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Billie' }))
    await canvas.findByText("Billie's team")
  },
}
