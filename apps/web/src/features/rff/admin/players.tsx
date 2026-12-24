import { ChartColumn, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { PageShell } from '../components/page-shell'
import { StatCard } from '../components/stat-card'
import { ImportDialog } from './components/import-dialog'
import { LoadStatsDialog } from './components/load-stats-dialog'
import { PlayersFilters, PlayersTable } from './components/players-table'
import { usePlayersAdmin } from './use-players-admin'

export function AdminPlayersPage() {
  const vm = usePlayersAdmin()
  if (!vm.ready) return <PageShell title='AFL players' loading={vm.isLoading} error={vm.error} />
  return (
    <PageShell
      title='AFL players'
      description={vm.description}
      actions={
        <div className='flex flex-wrap gap-2'>
          <Button variant='outline' onClick={vm.openStats}>
            <ChartColumn /> Player stats
          </Button>
          <Button onClick={vm.openImport}>
            <Upload /> Import club lists
          </Button>
        </div>
      }
    >
      <div className='mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4'>
        {vm.stats.map((s) => (
          <StatCard key={s.title} title={s.title} value={s.value} detail={s.detail} />
        ))}
      </div>
      <Card>
        <CardHeader>
          <PlayersFilters filters={vm.filters} />
        </CardHeader>
        <CardContent className='max-h-[36rem] overflow-auto'>
          <PlayersTable rows={vm.rows} />
          {vm.more && <p className='pt-3 text-center text-xs text-muted-foreground'>{vm.more}</p>}
        </CardContent>
      </Card>
      <ImportDialog season={vm.season} open={vm.importing} onOpenChange={vm.setImporting} />
      <LoadStatsDialog year={vm.season.season} open={vm.loadingStats} onOpenChange={vm.setLoadingStats} />
    </PageShell>
  )
}
