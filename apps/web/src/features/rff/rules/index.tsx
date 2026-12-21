import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { PageShell } from '../components/page-shell'
import { useRulesPage } from './use-rules-page'

export function RulesPage() {
  const vm = useRulesPage()
  if (!vm.ready) return <PageShell title='Rules' loading={vm.isLoading} error={vm.error} />
  return (
    <PageShell title='Rules' description={vm.description}>
      <div className='grid gap-4 lg:grid-cols-3'>
        <Card className='lg:col-span-2'>
          <CardHeader>
            <CardTitle>Competition</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className='divide-y'>
              {vm.items.map(([k, v]) => (
                <div key={k} className='grid gap-1 py-2.5 sm:grid-cols-[12rem_1fr]'>
                  <dt className='font-medium'>{k}</dt>
                  <dd className='text-muted-foreground'>{v}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Scoring</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className='divide-y'>
              {vm.scoring.map(([k, v]) => (
                <div key={k} className='py-2.5'>
                  <dt className='font-medium'>{k}</dt>
                  <dd className='text-muted-foreground'>{v}</dd>
                </div>
              ))}
            </dl>
            <p className='mt-2 text-xs text-muted-foreground'>{vm.scoringNote}</p>
          </CardContent>
        </Card>
      </div>
    </PageShell>
  )
}
