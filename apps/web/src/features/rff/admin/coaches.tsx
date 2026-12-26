import { Dices, UserPlus } from 'lucide-react'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { PageShell } from '../components/page-shell'
import { AddCoachDialog, LinkSignInDialog, RenameCoachDialog } from './components/coach-dialogs'
import { CoachesTable } from './components/coaches-table'
import { useCoachesAdmin } from './use-coaches-admin'

export function AdminCoachesPage() {
  const vm = useCoachesAdmin()
  if (!vm.ready) return <PageShell title='Coaches' loading={vm.isLoading} error={vm.error} />
  return (
    <PageShell
      title='Coaches'
      description={vm.description}
      actions={
        <div className='flex flex-wrap gap-2'>
          <Button variant='outline' onClick={vm.drawOrder} disabled={!vm.inSetup} loading={vm.drawing} title={vm.lockedHint}>
            <Dices /> Draw draft order
          </Button>
          <Button onClick={vm.addDialog.openDialog} disabled={!vm.inSetup} title={vm.lockedHint}>
            <UserPlus /> Add coach
          </Button>
        </div>
      }
    >
      <Card className='gap-0 py-0'>
        <CardContent className='px-0'>
          <CoachesTable rows={vm.rows} inSetup={vm.inSetup} removeLabel={vm.removeLabel} />
        </CardContent>
      </Card>

      <div className='mt-4 grid gap-4 md:grid-cols-2'>
        {vm.unlinked.length > 0 && (
          <Card className='md:col-span-2'>
            <CardHeader>
              <CardTitle>Signed in, not linked</CardTitle>
              <CardDescription>
                These people signed in but haven't claimed a coach, so they can't see the league. If one is a coach who
                can't find their name, link this email to them.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className='grid gap-2 text-sm'>
                {vm.unlinked.map((u) => (
                  <li key={u.email} className='flex flex-wrap justify-between gap-x-4'>
                    <span className='font-medium break-all'>{u.email}</span>
                    <span className='text-muted-foreground'>{u.seen}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle>Signing in</CardTitle>
            <CardDescription>
              Coaches sign in with a Microsoft account and pick their name the first time, which ties that sign-in to
              them in every season. You can link an email here instead, and reset one that's wrong. Nobody can claim an
              admin, so link theirs here. Emails stay in Azure, never in the code repo.
            </CardDescription>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Coaches change by season</CardTitle>
            <CardDescription>{vm.setupNote}</CardDescription>
          </CardHeader>
        </Card>
      </div>

      <LinkSignInDialog dialog={vm.linkDialog} />
      <AddCoachDialog dialog={vm.addDialog} />
      <RenameCoachDialog dialog={vm.renameDialog} />
      <ConfirmDialog
        open={vm.resetDialog.open}
        onOpenChange={vm.resetDialog.close}
        title={vm.resetDialog.title}
        desc={vm.resetDialog.description}
        confirmText={vm.resetDialog.confirmText}
        destructive
        isLoading={vm.resetDialog.saving}
        handleConfirm={vm.resetDialog.confirm}
      />
      <ConfirmDialog
        open={vm.removeDialog.open}
        onOpenChange={vm.removeDialog.close}
        title={vm.removeDialog.title}
        desc={vm.removeDialog.description}
        confirmText={vm.removeDialog.confirmText}
        destructive
        isLoading={vm.removeDialog.saving}
        handleConfirm={vm.removeDialog.confirm}
      />
    </PageShell>
  )
}
