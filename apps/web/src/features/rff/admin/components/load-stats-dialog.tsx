import { Check, CloudDownload, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { useLoadStats } from '../use-load-stats'

type Props = { year: number; open: boolean; onOpenChange: (open: boolean) => void }

export function LoadStatsDialog({ year, open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>{year} player stats</DialogTitle>
          <DialogDescription>
            Stores what every AFL player did each home and away round, named or not. It doesn't change any scores. Load a round again to
            pick up the AFL's corrections.
          </DialogDescription>
        </DialogHeader>
        {open && <StatRounds year={year} />}
      </DialogContent>
    </Dialog>
  )
}

function StatRounds({ year }: { year: number }) {
  const vm = useLoadStats(year)
  if (!vm.ready) return vm.isLoading ? <Skeleton className='h-64' /> : <p className='text-sm text-destructive'>{vm.error}</p>
  return (
    <>
      <ul className='max-h-80 divide-y overflow-auto rounded-md border px-3 text-sm'>
        {vm.rows.map((r) => (
          <li key={r.key} className='flex min-h-12 items-center gap-2 py-1.5'>
            <span className='min-w-0 flex-1'>
              <span className='flex items-center gap-1.5 font-medium'>
                {r.name}
                {r.complete && <Check className='size-4 text-primary' aria-label='Loaded' />}
              </span>
              <span className='text-xs text-muted-foreground'>{r.status}</span>
            </span>
            {r.action && (
              <Button variant='ghost' size='sm' onClick={r.load} disabled={vm.busy} loading={r.loading} aria-label={`${r.action}: ${r.name}`}>
                <RefreshCw /> {r.action}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <DialogFooter>
        <Button onClick={vm.loadAll} disabled={!vm.canLoadAll} loading={vm.busy}>
          <CloudDownload /> {vm.loadAllLabel}
        </Button>
      </DialogFooter>
    </>
  )
}
