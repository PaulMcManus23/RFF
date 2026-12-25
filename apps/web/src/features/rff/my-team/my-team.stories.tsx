import type { Meta, StoryObj } from '@storybook/react-vite'
import { pageStories } from '@/test-utils/page-stories'
import { screen } from 'storybook/test'
import { useAuthStore } from '@/stores/auth-store'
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
