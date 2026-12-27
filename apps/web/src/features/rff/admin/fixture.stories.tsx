import type { Meta, StoryObj } from '@storybook/react-vite'
import { pageStories } from '@/test-utils/page-stories'
import { demoSetupSeason } from '@/test-fixtures/demo-draft'
import { demoSeason } from '@/test-fixtures/demo-season'
import { makeFixture, setLockouts } from '@/lib/rff/fixture'
import { AdminFixturePage } from './fixture'

const meta: Meta = { title: 'Admin/Fixture', ...pageStories }
export default meta
type Story = StoryObj

export const AdminFixture: Story = {
  name: 'Before it’s made',
  // A season started in the app: no rounds until the fixture is made.
  parameters: { path: '/admin/fixture', season: demoSetupSeason() },
  render: () => <AdminFixturePage />,
}
export const AdminFixtureMade: Story = {
  name: 'Made',
  // Lockouts set for the first three rounds (7:40 pm Thursdays, Melbourne), the rest still to fill. AFL byes fetched.
  parameters: {
    path: '/admin/fixture',
    season: setLockouts(
      { ...makeFixture(demoSetupSeason(), 21).season, aflByes: { 11: ['ADE', 'BRI', 'GCS', 'RIC'], 12: ['GEE', 'GWS', 'PTA', 'SYD'], 13: ['FRE', 'NTH'] } },
      ['2027-03-11T08:40:00Z', '2027-03-18T08:40:00Z', '2027-03-25T08:40:00Z'].map((locksAt, i) => ({ round: i + 1, aflRound: i + 1, locksAt }))
    ).season,
  },
  render: () => <AdminFixturePage />,
}
export const AdminFixtureWithByes: Story = {
  name: 'With byes',
  parameters: {
    path: '/admin/fixture',
    season: makeFixture({ ...demoSetupSeason(), coaches: demoSetupSeason().coaches.slice(0, 7) }, 21).season,
  },
  render: () => <AdminFixturePage />,
}
export const AdminFixtureFinals: Story = {
  name: 'Finals',
  // Every regular round and two finals weeks played (round 21 scored like round 14, the same
  // games): the grand final is next.
  parameters: {
    path: '/admin/fixture',
    season: {
      ...demoSeason,
      status: 'finals',
      rounds: demoSeason.rounds
        .filter((r) => r.stage !== 'grand')
        .map((r) => (r.round === 21 ? { ...r, matches: demoSeason.rounds[13].matches } : r)),
    },
  },
  render: () => <AdminFixturePage />,
}
