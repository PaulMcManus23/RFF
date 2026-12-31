import type { Meta, StoryObj } from '@storybook/react-vite'
import { pageStories } from '@/test-utils/page-stories'
import { demoByePlanning, demoDraftSeason, demoSetupSeason } from '@/test-fixtures/demo-draft'
import { screen } from 'storybook/test'
import { useDraftDrawerStore } from '@/stores/draft-drawer-store'
import { useLiveStore } from '@/stores/live-store'
import type { Wish } from '@/lib/rff/wish-list'
import type { Season, SlotCode } from '@/lib/rff/types'
import { DraftPage } from '.'
import { SpectatorPage } from './spectator'

const meta: Meta = { title: 'Season/Draft', ...pageStories }
export default meta
type Story = StoryObj

export const Draft: Story = {
  parameters: { path: '/draft' },
  render: () => <DraftPage />,
}
/** Before the draft opens the page is the players beside a coach's wish list, or a tab each on a phone. */
export const DraftBeforeItOpens: Story = {
  name: 'Before it opens',
  parameters: { path: '/draft', season: demoSetupSeason() },
  render: () => <DraftPage />,
}
export const DraftLive: Story = {
  name: 'Live',
  parameters: { path: '/draft', season: demoDraftSeason(13) },
  render: () => <DraftPage />,
}
export const DraftByForm: Story = {
  name: 'Sorted by form',
  parameters: { path: '/draft', season: demoDraftSeason(13) },
  render: () => <DraftPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Best first: tackler' }))
  },
}
export const DraftPickDialog: Story = {
  name: 'Pick dialog',
  parameters: { path: '/draft', season: demoDraftSeason(13) },
  render: () => <DraftPage />,
  play: async ({ canvas, userEvent }) => {
    const [first] = await canvas.findAllByRole('button', { name: /^Draft / })
    await userEvent.click(first)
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
export const DraftResetDialog: Story = {
  name: 'Reset dialog',
  parameters: { path: '/draft', season: demoDraftSeason(13) },
  render: () => <DraftPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Reset draft' }))
  },
}
/** Made-up jottings on some of a season's players, in wish list order. */
const wishesFor = (season: Season, picks: [index: number, note: string, positions?: SlotCode[], smokie?: true][]): Wish[] =>
  picks.map(([i, note, positions = [], smokie = false], n) => ({
    player: season.players[i].player,
    club: season.players[i].club,
    note,
    positions,
    smokie,
    wished: true,
    rank: n + 1,
  }))
const personalWishes = wishesFor(demoDraftSeason(16), [
  [3, 'Best tackler going', ['M', 'T']],
  [40, 'Wait for round 3 if he slides', ['F']],
  [0, ''],
  [25, '', ['F', 'M', 'T'], true],
  [31, 'Ruck cover', ['R']],
])
const myPlayerNotes = (): Wish[] => {
  const [first, second] = demoDraftSeason(16).lists.alex
  return [
    { player: first.player, club: first.club, note: 'Goes forward when rested', positions: ['F', 'M'], smokie: false, wished: true, rank: 1 },
    { player: second.player, club: second.club, note: '', positions: ['T'], smokie: false, wished: false, rank: 0 },
  ]
}
/** Alex is on the clock: a wish list with some players gone, and a pick tagged. */
export const DraftPersonal: Story = {
  name: 'Personal view',
  parameters: { path: '/draft', season: demoDraftSeason(16), jottings: personalWishes },
  beforeEach: () => {
    useDraftDrawerStore.setState({ sides: { wishes: 'right', players: 'right' } })
  },
  render: () => <DraftPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Personal view' }))
    await userEvent.click(await screen.findByRole('tab', { name: 'My players' }))
    const [first] = await screen.findAllByRole('button', { name: 'Midfield' })
    await userEvent.click(first)
    await screen.findByText('M 1/3')
    await userEvent.click(screen.getByRole('tab', { name: 'Wish list' }))
  },
}
/** The same with a wish list under way and the draft order set, so it says which picks they have. */
export const DraftPersonalBeforeItOpens: Story = {
  name: 'Wish list before it opens',
  parameters: { path: '/draft', season: { ...demoSetupSeason(), draftOrderSet: true }, jottings: wishesFor(demoSetupSeason(), [[3, 'First choice'], [12, '']]) },
  render: () => <DraftPage />,
  play: async ({ canvas, userEvent }) => {
    await canvas.findByText('AFL players')
    // Only a narrow screen has tabs.
    const tab = canvas.queryByRole('tab', { name: /^Wish list/ })
    if (tab) await userEvent.click(tab)
  },
}
const setup = demoSetupSeason()
const withoutAlex = { ...setup, coaches: setup.coaches.filter((c) => c.id !== 'alex') }
/** Someone who isn't coaching has no wish list, so they see just the players. */
export const DraftNotCoachingBeforeItOpens: Story = {
  name: 'Before it opens, not coaching',
  parameters: { path: '/draft', season: withoutAlex },
  render: () => <DraftPage />,
}
/** The wish list narrowed to forwards and midfielders who are smokies. */
export const DraftWishListFiltered: Story = {
  ...DraftPersonal,
  name: 'Wish list, filtered',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Personal view' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Show forward options' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Show midfield options' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Only show smokies' }))
  },
}
/** Pointing at a tag says what it means. */
export const DraftTagTooltip: Story = {
  ...DraftPersonal,
  name: 'Tag tooltip',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Personal view' }))
    const [first] = await screen.findAllByRole('button', { name: 'Smokie' })
    await userEvent.hover(first)
  },
}
/** Their own players, with the positions each could fill and a note. */
export const DraftMyPlayers: Story = {
  ...DraftPersonal,
  name: 'My players',
  parameters: { ...DraftPersonal.parameters, jottings: myPlayerNotes() },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Personal view' }))
    await userEvent.click(await screen.findByRole('tab', { name: 'My players' }))
  },
}
/** Rounds where AFL byes leave them short stand out, and pointing at one says who's off. */
export const DraftByesTooltip: Story = {
  ...DraftPersonal,
  name: 'My players, byes tooltip',
  parameters: { path: '/draft', ...demoByePlanning() },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Personal view' }))
    await userEvent.click(await screen.findByRole('tab', { name: 'My players' }))
    await userEvent.click(await screen.findByRole('button', { name: /^AFL round 12 byes: short/ }))
  },
}
/** The wish list pinned left and the players right, with the sidebar and header out of the way. */
export const DraftFullScreen: Story = {
  ...DraftPersonal,
  name: 'Personal view, full screen',
  beforeEach: () => {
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
  name: 'Personal view, pinned both sides',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Personal view' }))
  },
}
/** The draft for a shared screen: no sidebar, no form, nothing private. */
export const DraftSpectator: Story = {
  name: 'Spectator view',
  parameters: { app: false, path: '/draft/spectate', season: demoDraftSeason(13) },
  beforeEach: () => useLiveStore.setState({ status: 'live' }),
  render: () => <SpectatorPage />,
}
/** Someone who opens its address too early. The board comes in when the draft opens. */
export const DraftSpectatorBeforeItOpens: Story = {
  ...DraftSpectator,
  name: 'Spectator view before it opens',
  parameters: { ...DraftSpectator.parameters, season: demoSetupSeason() },
}
