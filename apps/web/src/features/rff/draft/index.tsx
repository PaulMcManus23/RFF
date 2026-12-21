import { Play, RotateCcw, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageShell } from '../components/page-shell'
import { DraftBoard } from './components/draft-board'
import { LiveBadge } from './components/live-badge'
import { PickPanel } from './components/pick-panel'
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
            <Button onClick={vm.openDraft} disabled={vm.opening}>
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
            overall={vm.clock.overall}
            round={vm.clock.round}
            canPick={vm.clock.canPick}
            onChoose={vm.confirm.choose}
          />
        )}
        <div className={vm.clock ? 'min-w-0' : 'min-w-0 xl:col-span-2'}>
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
