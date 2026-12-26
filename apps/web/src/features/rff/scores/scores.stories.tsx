import type { Meta, StoryObj } from '@storybook/react-vite'
import { useLeagueGateway } from '@/lib/league/gateway-context'
import { pageStories } from '@/test-utils/page-stories'
import { demoByeSeason, demoSeason, demoStatsSeason } from '@/test-fixtures/demo-season'
import { ScoresPage } from '.'

const meta: Meta = { title: 'Season/Enter scores', ...pageStories }
export default meta
type Story = StoryObj

export const Scores: Story = {
  name: 'Enter scores',
  parameters: { path: '/scores' },
  render: () => <ScoresPage />,
}
export const ScoresBestOf: Story = {
  name: 'Best scores',
  // A fully scored round still open: emergencies who beat a starter count, and the starter doesn't.
  parameters: {
    path: '/scores',
    season: { ...demoSeason, lockedRounds: [], rounds: demoSeason.rounds.filter((r) => r.round === 20) },
  },
  render: () => <ScoresPage />,
}
export const ScoresWithStats: Story = {
  name: 'With stats',
  parameters: { path: '/scores', season: demoStatsSeason() },
  render: () => <ScoresPage />,
}
export const ScoresFromTheAfl: Story = {
  ...ScoresWithStats,
  name: 'Filled from the AFL',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Fetch AFL stats' }))
    await canvas.findByText(/filled in from the AFL/)
  },
}
export const ScoresCompared: Story = {
  name: 'Compared with the AFL',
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
export const ScoresPlayerMenu: Story = {
  name: 'Player menu',
  parameters: { path: '/scores' },
  render: () => <ScoresPage />,
  play: async ({ canvas, userEvent }) => {
    const [team] = await canvas.findAllByRole('list', { name: /team$/ })
    await userEvent.click(team.querySelectorAll<HTMLElement>('[aria-haspopup=menu]')[1])
  },
}
/** Someone with the same page open, whose scores for the last match save first. */
function SomeoneElse() {
  const gateway = useLeagueGateway()
  const { season, rounds } = demoSeason
  const save = () =>
    gateway.saveScores(season, 21, [0, 1].map((slot) => ({ match: rounds.find((r) => r.round === 21)!.matches.length - 1, side: 'home', slot, points: 64 + slot })))
  return (
    <button type='button' className='sr-only' onClick={save}>
      Someone else saves
    </button>
  )
}
export const ScoresSomeoneElseSaved: Story = {
  name: 'Someone else saved first',
  parameters: { path: '/scores', season: { ...demoSeason, settings: { ...demoSeason.settings, scoreEntry: 'points' } } },
  render: () => (
    <>
      <ScoresPage />
      <SomeoneElse />
    </>
  ),
  play: async ({ canvas, userEvent }) => {
    const teams = await canvas.findAllByRole('list', { name: /team$/ })
    await userEvent.type(teams[teams.length - 2].querySelectorAll('input')[0], '71')
    await userEvent.click(canvas.getByRole('button', { name: 'Someone else saves' }))
    await userEvent.click(canvas.getByRole('button', { name: /^Save/ }))
    await canvas.findByText('Someone else entered 64')
  },
}
export const ScoresWithByes: Story = {
  name: 'With byes',
  parameters: { path: '/scores', season: demoByeSeason() },
  render: () => <ScoresPage />,
}
