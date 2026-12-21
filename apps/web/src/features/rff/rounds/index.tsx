import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, Crown } from 'lucide-react'
import { scoreOfTheWeek } from '@/lib/rff/compute'
import { useSeason } from '@/lib/league/hooks'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MatchCard } from '../components/match-card'
import { PageShell } from '../components/page-shell'

export function RoundsPage() {
  const { data: season, isLoading, error } = useSeason()
  const search = useSearch({ from: '/_authenticated/rounds/' })
  const navigate = useNavigate({ from: '/rounds/' })
  if (!season) return <PageShell title='Rounds' loading={isLoading} error={error} />

  const rounds = season.rounds
  const current = rounds.find((r) => r.round === search.round) ?? rounds[rounds.length - 1]
  const idx = rounds.indexOf(current)
  const go = (n: number) => navigate({ search: { round: n } })
  const sow = current.stage === 'regular' ? scoreOfTheWeek(current, season.settings.teamScoring) : []
  const name = (id: string) => season.coaches.find((c) => c.id === id)!.name

  return (
    <PageShell
      title={current.name}
      description={
        sow.length ? (
          <span className='inline-flex items-center gap-1'>
            <Crown className='size-4 text-amber-500' />
            Score of the week: {sow.map((s) => name(s.coach)).join(' & ')} with {sow[0].score}
          </span>
        ) : (
          'Finals: no score-of-the-week prize'
        )
      }
      actions={
        <div className='flex items-center gap-2'>
          <Button variant='outline' size='icon' disabled={idx === 0} onClick={() => go(rounds[idx - 1].round)} aria-label='Previous round'>
            <ChevronLeft />
          </Button>
          <Select value={String(current.round)} onValueChange={(v) => go(Number(v))}>
            <SelectTrigger id='round' className='w-48'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {rounds.map((r) => (
                <SelectItem key={r.round} value={String(r.round)}>
                  {r.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant='outline' size='icon' disabled={idx === rounds.length - 1} onClick={() => go(rounds[idx + 1].round)} aria-label='Next round'>
            <ChevronRight />
          </Button>
        </div>
      }
    >
      <div className='grid gap-4 lg:grid-cols-2'>
        {current.matches.map((m, i) => (
          <MatchCard key={`${current.round}-${i}`} season={season} match={m} sow={sow.map((s) => s.coach)} defaultOpen />
        ))}
      </div>
      <p className='mt-4 text-xs text-muted-foreground'>
        Struck-through players didn't play. A highlighted emergency came in for that position.
      </p>
    </PageShell>
  )
}
