import { cn } from '@/lib/utils'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { useFormDialog } from './use-form-dialog'
import type { PlayerFormDialogInfo } from './use-player-form'

export function PlayerFormDialog({
  info,
}: {
  info: PlayerFormDialogInfo | null
}) {
  return (
    <Dialog
      open={info !== null}
      onOpenChange={(open) => !open && info?.close()}
    >
      {info && <PlayerSeasonContent key={info.key} info={info} />}
    </Dialog>
  )
}

function PlayerSeasonContent({ info }: { info: PlayerFormDialogInfo }) {
  const vm = useFormDialog(info)
  return (
    <DialogContent className='sm:max-w-2xl'>
      <DialogHeader>
        <DialogTitle>
          {vm.title}{' '}
          <span className='text-sm font-normal text-muted-foreground'>
            {vm.club}
          </span>
        </DialogTitle>
        <DialogDescription>{vm.description}</DialogDescription>
      </DialogHeader>
      <div className='grid grid-cols-2 gap-2 sm:grid-cols-4'>
        {vm.tiles.map((t) => (
          <button
            key={t.pos}
            type='button'
            onClick={t.choose}
            aria-pressed={t.on}
            autoFocus={t.on}
            className={cn(
              'rounded-md border p-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring',
              t.on && 'border-primary bg-primary/10'
            )}
          >
            <span className='block text-xs text-muted-foreground'>
              {t.name}
            </span>
            <span className='block text-lg font-semibold tabular-nums'>
              {t.average}
            </span>
            <span className='block text-xs text-muted-foreground tabular-nums'>
              {t.rank}
            </span>
            {t.change && (
              <span className='block text-xs text-muted-foreground tabular-nums'>
                {t.change}
              </span>
            )}
          </button>
        ))}
      </div>
      {vm.error && <p className='text-sm text-destructive'>{vm.error}</p>}
      {!vm.chart && !vm.error && <Skeleton className='h-48' />}
      {vm.chart && <RoundsChart chart={vm.chart} />}
    </DialogContent>
  )
}

type Chart = NonNullable<ReturnType<typeof useFormDialog>['chart']>

/** A bar for each round. Point at one, tap it or tab to it to read it below. */
function RoundsChart({ chart }: { chart: Chart }) {
  return (
    <div className='min-w-0'>
      <div className='flex justify-between gap-2 text-xs text-muted-foreground'>
        <span>{chart.title}</span>
        <span className='flex items-center gap-1.5'>
          <span className='w-4 border-t border-dashed border-muted-foreground' />{' '}
          {chart.average.label}
        </span>
      </div>
      <div className='relative mt-3 h-36 border-b'>
        <div
          className='pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-muted-foreground'
          style={{ bottom: chart.average.height }}
        />
        <div className='flex h-full gap-0.5'>
          {chart.bars.map((b) => (
            <button
              key={b.key}
              type='button'
              aria-label={b.label}
              onClick={b.pick}
              onFocus={b.pick}
              onMouseEnter={b.pick}
              className='flex h-full min-w-0 flex-1 items-end justify-center rounded-t-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'
            >
              <span
                className={cn(
                  'block w-full max-w-5 rounded-t-sm bg-primary',
                  !b.on && 'opacity-55'
                )}
                style={{ height: b.height }}
              />
            </button>
          ))}
        </div>
      </div>
      <div
        className='flex gap-0.5 text-center text-[10px] text-muted-foreground tabular-nums'
        aria-hidden
      >
        {chart.bars.map((b) => (
          <span
            key={b.key}
            className={cn(
              'min-w-0 flex-1 max-sm:even:invisible',
              b.on && 'font-semibold text-foreground'
            )}
          >
            {b.axis}
          </span>
        ))}
      </div>
      <p className='mt-2 text-sm' aria-live='polite'>
        {chart.readout}
      </p>
    </div>
  )
}
