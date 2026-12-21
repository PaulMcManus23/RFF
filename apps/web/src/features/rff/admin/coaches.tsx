import { Dices, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { PageShell } from '../components/page-shell'
import { AddCoachDialog, LinkSignInDialog } from './components/coach-dialogs'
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
          <Button variant='outline' onClick={vm.drawOrder} disabled={!vm.inSetup} title={vm.lockedHint}>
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
        <Card>
          <CardHeader>
            <CardTitle>Signing in</CardTitle>
            <CardDescription>
              Coaches sign in with a Microsoft account. Linking its email here ties that sign-in to the coach in
              every season. Emails stay in Azure, never in the code repo.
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
    </PageShell>
  )
}
