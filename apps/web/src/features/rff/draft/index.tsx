import { Link } from '@tanstack/react-router'
import {
  Maximize,
  Minimize,
  MonitorPlay,
  PanelsTopLeft,
  Play,
  RotateCcw,
  Undo2,
  UserRound,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageShell } from '../components/page-shell'
import { DraftBoard } from './components/draft-board'
import { LiveBadge } from './components/live-badge'
import { DockedDrawer, SheetDrawer } from './components/personal-drawer'
import { PickPanel } from './components/pick-panel'
import { useDraftPage } from './use-draft-page'

/** The draft: a coach's wish list before it opens, a live board while it runs, and the picks after. */
export function DraftPage() {
  const vm = useDraftPage()
  if (!vm.ready)
    return <PageShell title='Draft' loading={vm.isLoading} error={vm.error} />

  const drawers = vm.personal?.open && {
    ...vm.personal.drawers,
    props: {
      personal: vm.personal,
      canPick: vm.canPickWish,
      onChoose: vm.confirm.choose,
    },
  }
  return (
    <PageShell
      fit
      title={vm.title}
      description={vm.description}
      actions={
        <div className='flex flex-wrap items-center gap-2'>
          <LiveBadge status={vm.live.status} label={vm.live.label} />
          {vm.personal?.optional && (
            <Button
              variant={vm.personal.open ? 'secondary' : 'outline'}
              onClick={vm.personal.toggle}
              aria-pressed={vm.personal.open}
            >
              <UserRound /> Personal view
            </Button>
          )}
          {vm.personal?.open && vm.personal.drawers.hidden && (
            <Button variant='outline' onClick={vm.personal.drawers.show}>
              <PanelsTopLeft /> {vm.personal.drawers.hidden}
            </Button>
          )}
          <Button
            variant='outline'
            onClick={vm.fullScreen.toggle}
            aria-pressed={vm.fullScreen.on}
          >
            {vm.fullScreen.on ? <Minimize /> : <Maximize />}
            {vm.fullScreen.label}
          </Button>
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
      left={
        drawers &&
        drawers.left && (
          <DockedDrawer {...drawers.props} drawer={drawers.left} />
        )
      }
      right={
        drawers &&
        drawers.right && (
          <DockedDrawer {...drawers.props} drawer={drawers.right} />
        )
      }
    >
      {/* The search goes beside the board where there's room, or above it between two drawers. */}
      <div className='@container xl:min-h-0 xl:flex-1 xl:overflow-y-auto'>
        <div className='flex flex-col gap-4 xl:h-full xl:@2xl:flex-row'>
          {vm.clock && (
            <PickPanel
              season={vm.season}
              heading={vm.clock.heading}
              note={vm.clock.note}
              canPick={vm.clock.canPick}
              onChoose={vm.confirm.choose}
              wishes={
                vm.personal?.open && vm.personal.ready
                  ? vm.personal.wishes
                  : undefined
              }
            />
          )}
          {vm.browse && (
            <PickPanel
              season={vm.season}
              heading={vm.browse.heading}
              note={vm.browse.note}
              canPick={false}
              onChoose={vm.confirm.choose}
              wishes={vm.personal?.ready ? vm.personal.wishes : undefined}
              fill
            />
          )}
          {vm.board && (
            <DraftBoard
              order={vm.board.order}
              rows={vm.board.rows}
              className='min-w-0 xl:min-h-72 xl:flex-1 xl:@2xl:max-h-full xl:@2xl:min-h-0 xl:@2xl:self-start'
            />
          )}
        </div>
      </div>
      {drawers && <SheetDrawer {...drawers.props} />}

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
