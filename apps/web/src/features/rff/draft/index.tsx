import { Link } from '@tanstack/react-router'
import { MonitorPlay, Play, RotateCcw, Undo2, UserRound } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageShell } from '../components/page-shell'
import { DraftBoard } from './components/draft-board'
import { LiveBadge } from './components/live-badge'
import { PickPanel } from './components/pick-panel'
import { PlannedTeam } from './components/planned-team'
import { WishList } from './components/wish-list'
import { useDraftPage } from './use-draft-page'

/** The draft: a live board while it runs, and the season's picks after. */
export function DraftPage() {
  const vm = useDraftPage()
  if (!vm.ready)
    return <PageShell title='Draft' loading={vm.isLoading} error={vm.error} />

  return (
    <PageShell
      title={vm.title}
      description={vm.description}
      actions={
        <div className='flex flex-wrap items-center gap-2'>
          <LiveBadge status={vm.live.status} label={vm.live.label} />
          {vm.personal && (
            <Button
              variant={vm.personal.open ? 'secondary' : 'outline'}
              onClick={vm.personal.toggle}
              aria-pressed={vm.personal.open}
            >
              <UserRound /> Personal view
            </Button>
          )}
          <Button variant='outline' asChild>
            <Link to='/draft/spectate' target='_blank'>
              <MonitorPlay /> Spectator view
            </Link>
          </Button>
          {vm.undo && (
            <Button variant='outline' onClick={() => vm.undo?.setOpen(true)}>
              <Undo2 /> {vm.undo.label}
            </Button>
          )}
          {vm.reset && (
            <Button variant='outline' onClick={() => vm.reset?.setOpen(true)}>
              <RotateCcw /> {vm.reset.label}
            </Button>
          )}
          {vm.canOpen && (
            <Button onClick={vm.openDraft} loading={vm.opening}>
              <Play /> Open the draft
            </Button>
          )}
        </div>
      }
    >
      <div className='grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]'>
        {vm.clock && (
          <PickPanel
            season={vm.season}
            heading={vm.clock.heading}
            note={vm.clock.note}
            canPick={vm.clock.canPick}
            onChoose={vm.confirm.choose}
            wishes={vm.personal?.open ? vm.personal.wishes : undefined}
          />
        )}
        {vm.browse && (
          <PickPanel
            season={vm.season}
            heading={vm.browse.heading}
            note={vm.browse.note}
            canPick={false}
            onChoose={vm.confirm.choose}
            wishes={vm.personal?.wishes}
          />
        )}
        <div
          className={cn(
            // Below xl everything stacks in one column, with the wish list first.
            'min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4 max-xl:contents xl:grid',
            !vm.clock && !vm.browse && 'xl:col-span-2'
          )}
        >
          {vm.personal?.open && (
            <div className='gap-4 max-lg:contents lg:grid lg:grid-cols-2 lg:max-xl:order-first'>
              <WishList
                className='max-lg:order-first'
                wishes={vm.personal.wishes}
                canPick={vm.canPickWish}
                onChoose={vm.confirm.choose}
              />
              <PlannedTeam positions={vm.personal.positions} />
            </div>
          )}
          <DraftBoard order={vm.order} rows={vm.rows} />
        </div>
      </div>

      <ConfirmDialog
        open={!!vm.confirm.player}
        onOpenChange={(open) => !open && vm.confirm.cancel()}
        title={vm.confirm.title}
        desc={vm.confirm.description}
        confirmText='Draft'
        isLoading={vm.confirm.busy}
        handleConfirm={vm.confirm.submit}
      >
        {vm.confirm.error && (
          <p className='text-sm text-destructive'>{vm.confirm.error}</p>
        )}
      </ConfirmDialog>

      {vm.undo && (
        <ConfirmDialog
          open={vm.undo.open}
          onOpenChange={vm.undo.setOpen}
          title={`${vm.undo.label}?`}
          desc={vm.undo.description}
          confirmText='Undo pick'
          destructive
          isLoading={vm.undo.busy}
          handleConfirm={vm.undo.confirm}
        />
      )}
      {vm.reset && (
        <ConfirmDialog
          open={vm.reset.open}
          onOpenChange={vm.reset.setOpen}
          title={`${vm.reset.label}?`}
          desc={vm.reset.description}
          confirmText='Reset draft'
          destructive
          isLoading={vm.reset.busy}
          handleConfirm={vm.reset.confirm}
        />
      )}
    </PageShell>
  )
}
