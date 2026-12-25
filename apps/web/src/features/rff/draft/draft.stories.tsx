import type { Meta, StoryObj } from '@storybook/react-vite'
import { pageStories } from '@/test-utils/page-stories'
import { demoDraftSeason, demoSetupSeason } from '@/test-fixtures/demo-draft'
import { screen } from 'storybook/test'
import { useDraftDrawerStore } from '@/stores/draft-drawer-store'
import { useLiveStore } from '@/stores/live-store'
import type { Wish } from '@/lib/rff/wish-list'
import { useWishListStore, wishListKey } from '@/stores/wish-list-store'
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
/**
 * Wish lists in memory only. The deployed Storybook shares the app's browser storage, so saving
 * here could overwrite someone's own list.
 */
const keepWishes = (lists: Record<string, Wish[]>) =>
  useWishListStore.setState({
    lists,
    update: (key, change) =>
      useWishListStore.setState((s) => ({ lists: { ...s.lists, [key]: change(s.lists[key] ?? []) } })),
  })
const wishFor = (season: Season, picks: [index: number, note: string, positions?: SlotCode[], smokie?: true][]) =>
  keepWishes({
    [wishListKey(season.season, 'alex')]: picks.map(([i, note, positions, smokie]) => ({ ...season.players[i], note, positions, smokie })),
  })
const personalWishes = () =>
  wishFor(demoDraftSeason(16), [
    [3, 'Best tackler going', ['M', 'T']],
    [40, 'Wait for round 3 if he slides', ['F']],
    [0, ''],
    [25, '', ['F', 'M', 'T'], true],
    [31, 'Ruck cover', ['R']],
  ])
/** Alex is on the clock: a wish list with some players gone, and a pick tagged. */
export const DraftPersonal: Story = {
  name: 'Personal view',
  parameters: { path: '/draft', season: demoDraftSeason(16) },
  beforeEach: () => {
    useDraftDrawerStore.setState({ sides: { wishes: 'right', players: 'right' } })
    personalWishes()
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
/** Before the draft opens a coach can already build their wish list. */
export const DraftPersonalBeforeItOpens: Story = {
  name: 'Personal view before it opens',
  parameters: { path: '/draft', season: demoSetupSeason() },
  beforeEach: () => wishFor(demoSetupSeason(), [[3, 'First choice'], [12, '']]),
  render: () => <DraftPage />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Personal view' }))
  },
}
/** The wish list narrowed to players tagged as forwards. */
export const DraftWishListFiltered: Story = {
  ...DraftPersonal,
  name: 'Wish list by position',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Personal view' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Show forward options' }))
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
  beforeEach: () => {
    useDraftDrawerStore.setState({ sides: { wishes: 'right', players: 'right' } })
    const season = demoDraftSeason(16)
    const [first, second] = season.lists.alex
    keepWishes({
      [wishListKey(season.season, 'alex')]: [
        { player: first.player, club: first.club, note: 'Goes forward when rested', positions: ['F', 'M'] },
        { player: second.player, club: second.club, note: '', positions: ['T'], wished: false },
      ],
    })
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Personal view' }))
    await userEvent.click(await screen.findByRole('tab', { name: 'My players' }))
  },
}
/** The wish list pinned left and the players right, with the sidebar and header out of the way. */
export const DraftFullScreen: Story = {
  ...DraftPersonal,
  name: 'Personal view, full screen',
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
