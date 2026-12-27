import { Link } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, Copy, Crown, PencilLine } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CountingKey } from '../components/counting-badge'
import { MatchCard } from '../components/match-card'
import { NotStarted } from '../components/not-started'
import { PageShell } from '../components/page-shell'
import { useRoundsPage } from './use-rounds-page'

export function RoundsPage() {
  const vm = useRoundsPage()
  if (vm.state === 'loading') return <PageShell title='Rounds' loading={vm.isLoading} error={vm.error} />
  if (vm.state === 'not-started')
    return (
      <PageShell title='Rounds' description={vm.description}>
        <NotStarted message={vm.message} />
      </PageShell>
    )

  return (
    <PageShell
      title={vm.title}
      description={
        vm.sow ? (
          <span className='inline-flex items-center gap-1'>
            <Crown className='size-4 text-amber-500' />
            {vm.sow.text}
          </span>
        ) : (
          vm.noSowText
        )
      }
      actions={
        <div className='flex flex-wrap items-center gap-2'>
          <Button variant='outline' size='icon' disabled={!vm.previous} onClick={vm.previous ?? undefined} aria-label='Previous round'>
            <ChevronLeft />
          </Button>
          <Select value={vm.value} onValueChange={vm.choose}>
            <SelectTrigger id='round' className='w-48'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {vm.options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant='outline' size='icon' disabled={!vm.next} onClick={vm.next ?? undefined} aria-label='Next round'>
            <ChevronRight />
          </Button>
          <Button variant='outline' onClick={vm.copy}>
            <Copy /> Copy for chat
          </Button>
          {vm.enterScores && (
            <Button asChild>
              <Link to='/scores' search={vm.enterScores}>
                <PencilLine /> Enter scores
              </Link>
            </Button>
          )}
        </div>
      }
    >
      <CountingKey rule={vm.countingRule} />
      <div className='grid gap-4 lg:grid-cols-2'>
        {vm.round.matches.map((m, i) => (
          <MatchCard key={`${vm.round.round}-${i}`} season={vm.season} match={m} sow={vm.sowCoaches} editTeam={vm.editTeam} defaultOpen />
        ))}
      </div>
      <p className='mt-4 text-xs text-muted-foreground'>
        DNP: did not play. {vm.aflByes}
      </p>
    </PageShell>
  )
}
