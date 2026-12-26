import type { Meta, StoryObj } from '@storybook/react-vite'
import { screen } from 'storybook/test'
import { demoSeason } from '@/test-fixtures/demo-season'
import { ClaimPage } from '.'

// Before there's a coach there's no app around the page, so not pageStories.
const meta: Meta = {
  title: 'Sign in',
  parameters: { layout: 'fullscreen' },
  render: () => <ClaimPage email='robin@example.com' onClaimed={() => {}} />,
}
export default meta
type Story = StoryObj

/** The first few coaches have a sign-in, and the rest are there to claim. */
const linked = (count: number) => ({
  ...demoSeason,
  coaches: demoSeason.coaches.map((c, i) => (i < count ? { ...c, email: `${c.id}@example.com` } : c)),
})

export const Claim: Story = { name: 'Claim a coach', parameters: { season: linked(3) } }
export const ClaimConfirmDialog: Story = {
  name: 'Claim dialog',
  parameters: { season: linked(3) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Frankie' }))
    await screen.findByRole('alertdialog')
  },
}
export const NobodyLeft: Story = { name: 'Nobody left to claim', parameters: { season: linked(demoSeason.coaches.length) } }
