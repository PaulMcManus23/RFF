import { CalendarPlus, Save } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { PageShell } from '../components/page-shell'
import { LadderFinalsCard, ListsTeamsCard, MoneyCard, ScoringCard, SeasonStatusCard } from './components/season-cards'
import { NewSeasonDialog } from './new-season-dialog'
import { useSeasonSetup } from './use-season-setup'

export function AdminSeasonPage() {
  const vm = useSeasonSetup()
  if (!vm.ready) return <PageShell title='Season setup' loading={vm.isLoading} error={vm.error} />
  return (
    <PageShell
      title='Season setup'
      description={vm.description}
      actions={
        <div className='flex flex-wrap gap-2'>
          <Button variant='outline' onClick={vm.openNewSeason}>
            <CalendarPlus /> {vm.startNextLabel}
          </Button>
          <Button onClick={vm.save} disabled={!vm.canSave} loading={vm.saving}>
            <Save /> Save
          </Button>
        </div>
      }
    >
      <div className='grid gap-4 lg:grid-cols-2'>
        <SeasonStatusCard status={vm.status} />
        <MoneyCard money={vm.money} entryFee={vm.settings.entryFee} sow={vm.settings.sowAmount} />
        <LadderFinalsCard ladder={vm.ladder} settings={vm.settings} />
        <ListsTeamsCard teams={vm.teams} settings={vm.settings} />
        <ScoringCard scoring={vm.scoring} />
      </div>
      {vm.completeWarning && (
        <Alert className='mt-4'>
          <AlertDescription>{vm.completeWarning}</AlertDescription>
        </Alert>
      )}
      <NewSeasonDialog season={vm.season} open={vm.newSeasonOpen} onOpenChange={vm.setNewSeasonOpen} />
    </PageShell>
  )
}
