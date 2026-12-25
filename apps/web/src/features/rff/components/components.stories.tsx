import type { Meta, StoryObj } from '@storybook/react-vite'
import { Crown } from 'lucide-react'
import { demoSeason } from '@/test-fixtures/demo-season'
import { CoachAvatar, CoachName } from './coach-avatar'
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

/** A starter who didn't play, one who was beaten by his emergency, and one ruled out. */
export const LineupWithEmergency: Story = {
  render: () => {
    const homeLineup = match.homeLineup.map((s, i) =>
      i === 7 ? { ...s, points: null } : i === 11 ? { ...s, points: 41 } : i === 6 ? { ...s, dnp: true } : i === 0 ? { ...s, points: 1 } : i === 8 ? { ...s, points: 30 } : s
    )
    return (
      <div className='max-w-3xl'>
        <MatchCard season={demoSeason} match={{ ...match, homeLineup }} defaultOpen />
      </div>
    )
  },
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
