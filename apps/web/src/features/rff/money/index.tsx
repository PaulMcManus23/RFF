import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CoachName } from '../components/coach-avatar'
import { PageShell } from '../components/page-shell'
import { StatCard } from '../components/stat-card'
import { useMoneyPage } from './use-money-page'

export function MoneyPage() {
  const vm = useMoneyPage()
  if (!vm.ready) return <PageShell title='Money' loading={vm.isLoading} error={vm.error} />

  return (
    <PageShell title='Money' description={vm.description}>
      <div className='grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4'>
        {vm.stats.map((st) => (
          <StatCard key={st.title} title={st.title} value={st.value} detail={st.detail} />
        ))}
      </div>
      <Card className='mt-4'>
        <CardHeader>
          <CardTitle>Balances</CardTitle>
        </CardHeader>
        <CardContent className='px-0 sm:px-6'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Coach</TableHead>
                <TableHead className='hidden text-end sm:table-cell'>Entry</TableHead>
                <TableHead className='text-end'>SOW</TableHead>
                <TableHead className='text-end'>Prize</TableHead>
                <TableHead className='text-end'>Balance</TableHead>
                <TableHead className='hidden sm:table-cell'>Entry paid</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {vm.rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <CoachName name={r.name} draftPosition={r.draftPosition} />
                  </TableCell>
                  <TableCell className='hidden text-end tabular-nums sm:table-cell'>{r.entry}</TableCell>
                  <TableCell className='text-end tabular-nums'>{r.sow}</TableCell>
                  <TableCell className='text-end tabular-nums'>{r.prize}</TableCell>
                  <TableCell className={cn('text-end font-semibold tabular-nums', r.owing ? 'text-destructive' : 'text-emerald-600 dark:text-emerald-400')}>
                    {r.balance}
                  </TableCell>
                  <TableCell className='hidden sm:table-cell'>
                    <Badge variant={r.paidUp ? 'secondary' : 'destructive'}>{r.paid}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className='mt-3 px-6 text-xs text-muted-foreground sm:px-0'>{vm.note}</p>
        </CardContent>
      </Card>
    </PageShell>
  )
}
