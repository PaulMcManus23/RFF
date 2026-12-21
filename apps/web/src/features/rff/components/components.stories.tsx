import type { Meta, StoryObj } from '@storybook/react-vite'
import { Crown } from 'lucide-react'
import { demoSeason } from '@/test-fixtures/demo-season'
import { CoachAvatar, CoachName } from './coach-avatar'
import { Lineup } from './lineup'
import { MatchCard } from './match-card'
import { StatCard } from './stat-card'

const meta: Meta = { title: 'RFF/Components' }
export default meta
type Story = StoryObj

const match = demoSeason.rounds[0].matches[0]

export const Coaches: Story = {
  render: () => (
    <div className='flex flex-wrap gap-4'>
      {demoSeason.coaches.map((c) => (
        <span key={c.id} className='flex items-center gap-3'>
          <CoachAvatar name={c.name} draftPosition={c.draftPosition} size='lg' />
          <CoachName name={c.name} draftPosition={c.draftPosition} />
        </span>
      ))}
    </div>
  ),
}

export const Stat: Story = {
  render: () => (
    <div className='grid max-w-md grid-cols-2 gap-3'>
      <StatCard title='Premiers' value='Alex' detail='Beat Billie in the Enchilada Bowl' icon={Crown} />
      <StatCard title='Highest score' value={262} detail='Casey, round 7' />
    </div>
  ),
}

export const LineupWithEmergency: Story = {
  render: () => (
    <div className='max-w-sm'>
      <Lineup
        slots={match.homeLineup.map((s, i) =>
          i === 7 ? { ...s, points: null } : i === 11 ? { ...s, points: 41 } : s
        )}
      />
    </div>
  ),
}

export const MatchCollapsed: Story = {
  render: () => (
    <div className='max-w-xl'>
      <MatchCard season={demoSeason} match={match} sow={[match.home]} />
    </div>
  ),
}

export const MatchWithLineups: Story = {
  render: () => (
    <div className='max-w-3xl'>
      <MatchCard season={demoSeason} match={match} defaultOpen label='Round 1 · Game 1' />
    </div>
  ),
}
