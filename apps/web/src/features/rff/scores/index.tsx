import { CloudDownload, Lock, LockOpen, Save } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { NotStarted } from '../components/not-started'
import { PageShell } from '../components/page-shell'
import { MatchScoreCard } from './components/match-score-card'
import { useScoreEntry } from './use-score-entry'

export function ScoresPage() {
  const vm = useScoreEntry()
  if (!vm.ready)
    return (
      <PageShell title='Enter scores' loading={vm.isLoading} error={vm.error}>
        {vm.notStarted && <NotStarted message={vm.notStarted} />}
      </PageShell>
    )
  return (
    <PageShell
      title='Enter scores'
      description='Any coach can enter scores. Every change goes in the activity log.'
      actions={
        <div className='flex flex-wrap items-center gap-2'>
          <Select value={vm.round} onValueChange={vm.selectRound}>
            <SelectTrigger className='w-44' aria-label='Round'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {vm.rounds.map((r) => (
                <SelectItem key={r.value} value={r.value}>
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {vm.isAdmin && (
            <Button variant='outline' onClick={vm.toggleLock} disabled={!vm.canToggleLock} loading={vm.locking}>
              {vm.locked ? <LockOpen /> : <Lock />} {vm.lockLabel}
            </Button>
          )}
          <Button variant='outline' onClick={vm.fetch} disabled={!vm.canFetch} loading={vm.fetching}>
            <CloudDownload /> {vm.fetchLabel}
          </Button>
          <Button onClick={vm.save} disabled={!vm.canSave} loading={vm.saving}>
            <Save /> {vm.saveLabel}
          </Button>
        </div>
      }
    >
      <p className='mb-2 text-sm text-muted-foreground'>{vm.entryNote} {vm.rulingNote}</p>
      <div className='mb-4 flex flex-wrap items-center gap-2 text-xs'>
        {vm.locked && (
          <Badge variant='secondary' className='gap-1'>
            <Lock className='size-3' /> {vm.lockedLabel}
          </Badge>
        )}
        {vm.legend.map((l) => (
          <Badge key={l.pos} variant='outline' className='font-normal text-muted-foreground'>
            <span className='font-semibold text-foreground'>{l.pos}</span> {l.rule}
          </Badge>
        ))}
      </div>
      <p className='mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground'>
        <span className='flex items-center gap-1.5'>
          <Badge className='w-8 justify-center px-0'>M</Badge> <span className='font-semibold text-foreground'>30</span> Counts: {vm.countingRule}
        </span>
        <span className='flex items-center gap-1.5'>
          <Badge variant='outline' className='w-8 justify-center px-0 text-muted-foreground'>
            M
          </Badge>
          <span className='line-through'>12</span> Doesn’t count
        </span>
      </p>
      {vm.afl && (
        <Alert className='mb-4 border-primary/40 bg-primary/5'>
          <CloudDownload />
          <AlertTitle>{vm.afl.headline}</AlertTitle>
          <AlertDescription>
            <p>{vm.afl.detail}</p>
            {vm.afl.help && <p>{vm.afl.help}</p>}
          </AlertDescription>
        </Alert>
      )}
      {/* Stat boxes need the room: one match per row. */}
      <div className={cn('grid gap-4', !vm.entersStats && 'xl:grid-cols-2')}>
        {vm.matches.map((m) => (
          <MatchScoreCard key={m.key} home={m.home} away={m.away} locked={vm.locked} entersStats={vm.entersStats} />
        ))}
      </div>
    </PageShell>
  )
}
