import type { Meta, StoryObj } from '@storybook/react-vite'
import { useAuthStore } from '@/stores/auth-store'
import { pageStories } from '@/test-utils/page-stories'
import { makeFixture } from '@/lib/rff/fixture'
import { demoByeSeason, demoSeason } from '@/test-fixtures/demo-season'
import { RoundsPage } from '.'

const meta: Meta = { title: 'Season/Rounds', ...pageStories }
export default meta
type Story = StoryObj

export const Rounds: Story = {
  parameters: { path: '/rounds' },
  render: () => <RoundsPage />,
}
/** A round still to be played: an admin can change every team. */
export const RoundToCome: Story = {
  name: 'Still to play',
  parameters: { path: '/rounds?round=21' },
  render: () => <RoundsPage />,
}
/** A coach (not an admin) can change only their own team. */
export const RoundToComeAsCoach: Story = {
  ...RoundToCome,
  name: 'Still to play, as a coach',
  beforeEach: () => {
    useAuthStore.setState({ session: { coachId: 'alex', name: 'Alex', isAdmin: false, token: 'story' } })
  },
}
const made = makeFixture({ ...demoSeason, status: 'setup', rounds: [], lockedRounds: [] }, 14).season
/** The season's first round, before anyone has named a team. */
export const RoundWithNoTeams: Story = {
  name: 'No teams yet',
  parameters: {
    path: '/rounds',
    season: { ...made, status: 'in-season', rounds: made.rounds.map((r) => (r.round === 1 ? { ...r, locksAt: '2100-03-11T08:40:00Z' } : r)) },
  },
  render: () => <RoundsPage />,
}
export const RoundWithByes: Story = {
  name: 'With byes',
  parameters: { path: '/rounds', season: demoByeSeason() },
  render: () => <RoundsPage />,
}
