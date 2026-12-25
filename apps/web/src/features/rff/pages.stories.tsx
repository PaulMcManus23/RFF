import { demoDraftSeason, demoSetupSeason } from '@/test-fixtures/demo-draft'
import { demoByeSeason, demoSeason, demoStatsSeason } from '@/test-fixtures/demo-season'
import { makeFixture, setLockouts } from '@/lib/rff/fixture'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, screen, waitFor } from 'storybook/test'
import { useAuthStore } from '@/stores/auth-store'
import { useDraftDrawerStore } from '@/stores/draft-drawer-store'
import { useLiveStore } from '@/stores/live-store'
import { useWishListStore, wishListKey } from '@/stores/wish-list-store'
import type { Season } from '@/lib/rff/types'
import { useSlowRequests } from '@/lib/league/slow-requests'
import { Toaster } from '@/components/ui/sonner'
import { WakingUpNotice } from '@/components/waking-up-notice'
import { AdminActivityPage } from './admin/activity'
import { AdminCoachesPage } from './admin/coaches'
import { AdminFixturePage } from './admin/fixture'
import { AdminPlayersPage } from './admin/players'
import { AdminSeasonPage } from './admin/season'
import { DraftPage } from './draft'
import { SpectatorPage } from './draft/spectator'
import { FinalsPage } from './finals'
import { HistoryPage } from './history'
import { LadderPage } from './ladder'
import { ListsPage } from './lists'
import { MoneyPage } from './money'
import { MyTeamPage } from './my-team'
import { RulesPage } from './rules'
import { RoundsPage } from './rounds'
import { ScoresPage } from './scores'

// Full pages rendered against the fictional demo season (see .storybook/preview.tsx).
const meta: Meta = {
  title: 'RFF/Pages',
  parameters: { layout: 'fullscreen', app: true },
  beforeEach: () => {
    useAuthStore.setState({
      session: { coachId: 'alex', name: 'Alex', isAdmin: true, token: 'story' },
    })
  },
}
export default meta
type Story = StoryObj

export const Ladder: Story = {
  parameters: { path: '/' },
  render: () => <LadderPage />,
}
/** A cold start: the free database is waking up, so the first call is slow. */
export const WakingUp: Story = {
  name: 'Waking up',
  parameters: { path: '/' },
  beforeEach: () => {
    useSlowRequests.setState({ slow: 1 })
    return () => useSlowRequests.setState({ slow: 0 })
  },
  render: () => (
    <>
      <LadderPage />
      <Toaster />
      <WakingUpNotice />
    </>
  ),
  play: async () => {
    await screen.findByText('Waking up RFF…')
  },
}
export const PastSeason: Story = {
  name: 'Past season',
  parameters: { path: '/', years: [2024, 2025, 2026], chosen: 2025 },
  render: () => <LadderPage />,
}
export const SeasonSwitcherMenu: Story = {
  name: 'Season switcher menu',
  parameters: { path: '/', years: [2024, 2025, 2026] },
  render: () => <LadderPage />,
  play: async ({ canvas, userEvent }) => {
    // On a phone the sidebar is closed: open it first (it opens in a sheet outside the canvas).
    await canvas.findByRole('heading', { name: 'Ladder' })
    if (!canvas.queryByRole('button', { name: 'Switch season' }))
      await userEvent.click(canvas.getByRole('button', { name: 'Toggle Sidebar' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Switch season' }))
  },
}
export const LadderBeforeTheSeason: Story = {
  name: 'Ladder before the season',
  parameters: { path: '/', season: demoSetupSeason() },
  render: () => <LadderPage />,
}
export const Rounds: Story = {
  parameters: { path: '/rounds' },
  render: () => <RoundsPage />,
}
export const RoundWithByes: Story = {
  name: 'Round with byes',
  parameters: { path: '/rounds', season: demoByeSeason() },
  render: () => <RoundsPage />,
}
export const ScoresWithByes: Story = {
  name: 'Scores with byes',
  parameters: { path: '/scores', season: demoByeSeason() },
  render: () => <ScoresPage />,
}
export const LadderWithByes: Story = {
  name: 'Ladder with byes',
  parameters: { path: '/', season: demoByeSeason() },
  render: () => <LadderPage />,
}
export const Finals: Story = {
  parameters: { path: '/finals' },
  render: () => <FinalsPage />,
}
export const Draft: Story = {
  parameters: { path: '/draft' },
  render: () => <DraftPage />,
}
export const DraftBeforeItOpens: Story = {
  name: 'Draft before it opens',
  parameters: { path: '/draft', season: demoSetupSeason() },
  render: () => <DraftPage />,
}
export const DraftLive: Story = {
  name: 'Draft live',
  parameters: { path: '/draft', season: demoDraftSeason(13) },
  render: () => <DraftPage />,
}
const wishFor = (season: Season, picks: [index: number, note: string][]) =>
  useWishListStore.setState({
    lists: {
      [wishListKey(season.season, 'alex')]: picks.map(([i, note]) => ({ ...season.players[i], note })),
    },
  })
const personalWishes = () =>
  wishFor(demoDraftSeason(16), [[3, 'Best tackler going'], [40, 'Wait for round 3 if he slides'], [0, ''], [25, ''], [31, 'Ruck cover']])
/** Alex is on the clock: a wish list with some players gone, and positions planned. */
export const DraftPersonal: Story = {
  name: 'Draft personal view',
  parameters: { path: '/draft', season: demoDraftSeason(16) },
  beforeEach: () => {
    useDraftDrawerStore.setState({ sides: { wishes: 'right', players: 'right' } })
    personalWishes()
  },
  render: () => <DraftPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Personal view' }))
    await userEvent.click(await screen.findByRole('tab', { name: 'My players' }))
    const [first] = await screen.findAllByRole('combobox', { name: /^Position for / })
    await waitFor(() => expect(first).toBeEnabled())
    await userEvent.click(first)
    await userEvent.click(await screen.findByRole('option', { name: 'Midfield' }))
    await screen.findByText('M 1/3')
    await userEvent.click(screen.getByRole('tab', { name: 'Wish list' }))
  },
}
/** The wish list pinned left and the players right, with the sidebar and header out of the way. */
export const DraftFullScreen: Story = {
  ...DraftPersonal,
  name: 'Draft full screen',
  beforeEach: () => {
    personalWishes()
    useDraftDrawerStore.setState({ sides: { wishes: 'left', players: 'right' } })
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Full screen' }))
    await userEvent.click(await canvas.findByRole('button', { name: 'Personal view' }))
  },
}
/** The same two drawers with the sidebar showing: the search moves above the board. */
export const DraftPinnedBothSides: Story = {
  ...DraftFullScreen,
  name: 'Draft pinned both sides',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Personal view' }))
  },
}
/** Before the draft opens a coach can already build their wish list. */
export const DraftPersonalBeforeItOpens: Story = {
  name: 'Draft personal view before it opens',
  parameters: { path: '/draft', season: demoSetupSeason() },
  beforeEach: () => wishFor(demoSetupSeason(), [[3, 'First choice'], [12, '']]),
  render: () => <DraftPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Personal view' }))
  },
}
/** The draft for a shared screen: no sidebar, no form, nothing private. */
export const DraftSpectator: Story = {
  name: 'Draft spectator view',
  parameters: { app: false, path: '/draft/spectate', season: demoDraftSeason(13) },
  beforeEach: () => useLiveStore.setState({ status: 'live' }),
  render: () => <SpectatorPage />,
}
export const DraftPickDialog: Story = {
  name: 'Draft pick dialog',
  parameters: { path: '/draft', season: demoDraftSeason(13) },
  render: () => <DraftPage />,
  play: async ({ canvas, userEvent }) => {
    const [first] = await canvas.findAllByRole('button', { name: /^Draft / })
    await userEvent.click(first)
  },
}
export const DraftByForm: Story = {
  name: 'Draft sorted by form',
  parameters: { path: '/draft', season: demoDraftSeason(13) },
  render: () => <DraftPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Best first: tackler' }))
  },
}
export const DraftPlayerFormDialog: Story = {
  name: 'Player form dialog',
  parameters: { path: '/draft', season: demoDraftSeason(13) },
  render: () => <DraftPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Best first: tackler' }))
    const [first] = await canvas.findAllByRole('button', { name: /'s season/ })
    await userEvent.click(first)
  },
}
export const ListsAvailable: Story = {
  name: 'Lists available',
  parameters: { path: '/lists' },
  render: () => <ListsPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('tab', { name: 'Available' }))
    await userEvent.click(await canvas.findByRole('button', { name: 'Best first: ruck' }))
  },
}
export const DraftResetDialog: Story = {
  name: 'Draft reset dialog',
  parameters: { path: '/draft', season: demoDraftSeason(13) },
  render: () => <DraftPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Reset draft' }))
  },
}
export const MyTeam: Story = {
  parameters: { path: '/my-team' },
  render: () => <MyTeamPage />,
}
/** A coach (not an admin) sees only their own team. */
export const MyTeamAsCoach: Story = {
  name: 'My team as a coach',
  parameters: { path: '/my-team' },
  beforeEach: () => {
    useAuthStore.setState({ session: { coachId: 'alex', name: 'Alex', isAdmin: false, token: 'story' } })
  },
  render: () => <MyTeamPage />,
}
/** An admin naming another coach's team. */
export const MyTeamOtherCoach: Story = {
  name: 'My team, another coach',
  parameters: { path: '/my-team' },
  render: () => <MyTeamPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('combobox', { name: 'Coach' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Billie' }))
    await canvas.findByText("Billie's team")
  },
}
export const ScoresWithStats: Story = {
  name: 'Scores with stats',
  parameters: { path: '/scores', season: demoStatsSeason() },
  render: () => <ScoresPage />,
}
export const SeasonSetupWithStats: Story = {
  name: 'Season setup with stats',
  // Before the season starts, so player scoring can still change.
  parameters: { path: '/admin', season: { ...demoStatsSeason(), status: 'setup' } },
  render: () => <AdminSeasonPage />,
}
export const Lists: Story = {
  parameters: { path: '/lists' },
  render: () => <ListsPage />,
}
export const Money: Story = {
  parameters: { path: '/money' },
  render: () => <MoneyPage />,
}
export const History: Story = {
  parameters: { path: '/history' },
  render: () => <HistoryPage />,
}
export const Rules: Story = {
  parameters: { path: '/rules' },
  render: () => <RulesPage />,
}
export const ScoresFromTheAfl: Story = {
  ...ScoresWithStats,
  name: 'Scores from the AFL',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Fetch AFL stats' }))
    await canvas.findByText(/filled in from the AFL/)
  },
}
export const ScoresCompared: Story = {
  name: 'Scores compared with the AFL',
  // Every round locked, so it opens on the last one.
  parameters: {
    path: '/scores',
    season: { ...demoSeason, rounds: demoSeason.rounds.filter((r) => r.round <= 20) },
  },
  render: () => <ScoresPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Compare with AFL' }))
    await canvas.findByText(/from the AFL\./)
  },
}
export const ScoresBestOf: Story = {
  name: 'Scores best of',
  // A fully scored round still open: emergencies who beat a starter count, and the starter doesn't.
  parameters: {
    path: '/scores',
    season: { ...demoSeason, lockedRounds: [], rounds: demoSeason.rounds.filter((r) => r.round === 20) },
  },
  render: () => <ScoresPage />,
}
export const ScoresPlayerMenu: Story = {
  name: 'Scores player menu',
  parameters: { path: '/scores' },
  render: () => <ScoresPage />,
  play: async ({ canvas, userEvent }) => {
    const [team] = await canvas.findAllByRole('list', { name: /team$/ })
    await userEvent.click(team.querySelectorAll<HTMLElement>('[aria-haspopup=menu]')[1])
  },
}
export const Scores: Story = {
  parameters: { path: '/scores' },
  render: () => <ScoresPage />,
}

export const ListsDelistDialog: Story = {
  parameters: { path: '/lists' },
  name: 'Lists delist dialog',
  render: () => <ListsPage />,
  play: async ({ canvas, userEvent }) => {
    const [first] = await canvas.findAllByRole('button', { name: /^Delist / })
    await userEvent.click(first)
    const options = await screen.findAllByRole('option')
    await userEvent.click(options[2])
  },
}

export const AdminSeason: Story = {
  parameters: { path: '/admin' },
  name: 'Admin season setup',
  render: () => <AdminSeasonPage />,
}
// Made-up people who coached in earlier seasons and sat this one out.
const formerCoaches = [
  { personId: 'robin', name: 'Robin', coachId: 'robin', lastSeason: 2025 },
  { personId: 'sky', name: 'Sky', coachId: 'sky', lastSeason: 2023 },
]

export const AdminNewSeasonDialog: Story = {
  parameters: { path: '/admin', people: formerCoaches },
  name: 'Admin new season dialog',
  render: () => <AdminSeasonPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole('button', { name: /Start 2027/ })
    )
  },
}
export const AdminCoaches: Story = {
  parameters: { path: '/admin/coaches' },
  name: 'Admin coaches',
  render: () => <AdminCoachesPage />,
}
export const AdminCoachesAddDialog: Story = {
  name: 'Admin coaches add dialog',
  parameters: { path: '/admin/coaches', season: demoSetupSeason(), people: formerCoaches },
  render: () => <AdminCoachesPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: /Add coach/ }))
  },
}
export const AdminCoachesRenameDialog: Story = {
  name: 'Admin coaches rename dialog',
  parameters: { path: '/admin/coaches' },
  render: () => <AdminCoachesPage />,
  play: async ({ canvas, userEvent }) => {
    const [first] = await canvas.findAllByRole('button', { name: /^Actions for / })
    await userEvent.click(first)
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }))
  },
}
export const AdminCoachesRemoveDialog: Story = {
  name: 'Admin coaches remove dialog',
  // While the season is set up, after the fixture was made: removing a coach clears it.
  parameters: { path: '/admin/coaches', season: makeFixture(demoSetupSeason(), 14).season },
  render: () => <AdminCoachesPage />,
  play: async ({ canvas, userEvent }) => {
    const [first] = await canvas.findAllByRole('button', { name: /^Actions for / })
    await userEvent.click(first)
    await userEvent.click(await screen.findByRole('menuitem', { name: /^Remove from / }))
  },
}
export const AdminFixture: Story = {
  name: 'Admin fixture',
  // A season started in the app: no rounds until the fixture is made.
  parameters: { path: '/admin/fixture', season: demoSetupSeason() },
  render: () => <AdminFixturePage />,
}
export const AdminFixtureMade: Story = {
  name: 'Admin fixture made',
  // Lockouts set for the first three rounds (7:40 pm Thursdays, Melbourne), the rest still to fill.
  parameters: {
    path: '/admin/fixture',
    season: setLockouts(
      makeFixture(demoSetupSeason(), 21).season,
      ['2027-03-11T08:40:00Z', '2027-03-18T08:40:00Z', '2027-03-25T08:40:00Z'].map((locksAt, i) => ({ round: i + 1, aflRound: i + 1, locksAt }))
    ).season,
  },
  render: () => <AdminFixturePage />,
}
export const AdminFixtureWithByes: Story = {
  name: 'Admin fixture with byes',
  parameters: {
    path: '/admin/fixture',
    season: makeFixture({ ...demoSetupSeason(), coaches: demoSetupSeason().coaches.slice(0, 7) }, 21).season,
  },
  render: () => <AdminFixturePage />,
}
export const AdminFixtureFinals: Story = {
  name: 'Admin fixture finals',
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
export const AdminPlayers: Story = {
  parameters: { path: '/admin/players' },
  name: 'Admin AFL players',
  render: () => <AdminPlayersPage />,
}
export const AdminImportDialog: Story = {
  parameters: { path: '/admin/players' },
  name: 'Admin import dialog',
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
  name: 'Admin fetch players dialog',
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
  name: 'Admin player stats dialog',
  render: () => <AdminPlayersPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole('button', { name: /Player stats/ })
    )
  },
}
export const AdminActivity: Story = {
  parameters: { path: '/admin/activity' },
  name: 'Admin activity log',
  render: () => <AdminActivityPage />,
}
