import { Skeleton } from '@/components/ui/skeleton'
import { CoachAvatar, CoachName } from '../components/coach-avatar'
import { LoadError } from '../components/load-error'
import { DraftBoard } from './components/draft-board'
import { LiveBadge } from './components/live-badge'
import { useSpectatorPage } from './use-spectator-page'

/** The draft on its own, for sharing in a meeting: nothing to press and nothing private. */
export function SpectatorPage() {
  const vm = useSpectatorPage()
  if (!vm.ready)
    return (
      <main className='p-6'>
        {vm.error ? (
          <LoadError message={vm.error.message} />
        ) : (
          <Skeleton className='h-96' />
        )}
      </main>
    )

  return (
    <main className='flex h-svh flex-col gap-3 p-3 sm:gap-4 sm:p-5'>
      <header className='flex flex-wrap items-center gap-x-10 gap-y-3'>
        <div className='flex items-center gap-4' aria-live='polite'>
          {vm.clock ? (
            <>
              <CoachAvatar
                name={vm.clock.coach.name}
                draftPosition={vm.clock.coach.draftPosition}
                size='lg'
              />
              <div>
                <p className='text-sm text-muted-foreground'>
                  On the clock. {vm.clock.detail}
                </p>
                <p className='text-3xl font-bold tracking-tight sm:text-4xl'>
                  {vm.clock.coach.name}
                </p>
              </div>
            </>
          ) : (
            <p className='text-3xl font-bold tracking-tight'>{vm.message}</p>
          )}
        </div>
        {vm.comingUp.length > 0 && (
          <div>
            <p className='mb-1 text-sm text-muted-foreground'>Coming up</p>
            <ol className='flex flex-wrap gap-4 text-lg'>
              {vm.comingUp.map((c) => (
                <li key={c.overall}>
                  <CoachName
                    name={c.coach.name}
                    draftPosition={c.coach.draftPosition}
                  />
                </li>
              ))}
            </ol>
          </div>
        )}
        {vm.lastPick && (
          <div>
            <p className='mb-1 text-sm text-muted-foreground'>
              {vm.lastPick.label}
            </p>
            <p className='text-lg font-medium'>
              {vm.lastPick.player}{' '}
              <span className='font-normal text-muted-foreground'>
                {vm.lastPick.club}
              </span>
            </p>
          </div>
        )}
        <div className='flex items-center gap-3 sm:ms-auto'>
          <h1 className='font-medium'>{vm.title}</h1>
          <LiveBadge status={vm.live.status} label={vm.live.label} />
        </div>
      </header>
      {vm.board && (
        <DraftBoard order={vm.board.order} rows={vm.board.rows} follow />
      )}
    </main>
  )
}
