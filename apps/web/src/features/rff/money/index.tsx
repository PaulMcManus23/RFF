import { money } from '@/lib/rff/compute'
import { useSeason } from '@/lib/rff/use-season'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CoachName } from '../components/coach-avatar'
import { PageShell } from '../components/page-shell'
import { StatCard } from '../components/stat-card'

const aud = (n: number) =>
  n.toLocaleString('en-AU', { style: 'currency', currency: 'AUD', maximumFractionDigits: 0 })

export function MoneyPage() {
  const { data: season, isLoading, error } = useSeason()
  if (!season) return <PageShell title='Money' loading={isLoading} error={error} />
  const m = money(season)
  const s = season.settings
  const regular = season.rounds.filter((r) => r.stage === 'regular').length

  return (
    <PageShell title='Money' description='Entry, score-of-the-week winnings and prize money.'>
      <div className='grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4'>
        <StatCard title='Pool' value={aud(m.pool)} detail={`${season.coaches.length} coaches × ${aud(s.entryFee)}`} />
        <StatCard title='Score of the week' value={aud(regular * s.sowAmount)} detail={`${regular} rounds × ${aud(s.sowAmount)}`} />
        <StatCard title='Prize pool' value={aud(m.prizePool)} detail={s.prizeSplit.map((p) => `${p * 100}%`).join(' / ')} />
        <StatCard title='Prizes' value={m.prizes.map(aud).join(' · ')} detail='1st · 2nd · 3rd' />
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
              {m.rows.map((r) => (
                <TableRow key={r.coach.id}>
                  <TableCell>
                    <CoachName name={r.coach.name} draftPosition={r.coach.draftPosition} />
                  </TableCell>
                  <TableCell className='hidden text-end tabular-nums sm:table-cell'>{aud(r.entry)}</TableCell>
                  <TableCell className='text-end tabular-nums'>{aud(r.sowMoney)}</TableCell>
                  <TableCell className='text-end tabular-nums'>{r.prize ? aud(r.prize) : '—'}</TableCell>
                  <TableCell className={cn('text-end font-semibold tabular-nums', r.balance < 0 ? 'text-destructive' : 'text-emerald-600 dark:text-emerald-400')}>
                    {aud(r.balance)}
                  </TableCell>
                  <TableCell className='hidden sm:table-cell'>
                    <Badge variant={r.coach.paid ? 'secondary' : 'destructive'}>{r.coach.paid ? 'Paid' : 'Owing'}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className='mt-3 px-6 text-xs text-muted-foreground sm:px-0'>
            Balance = carried over − entry + SOW + prize. Positive means the league owes the coach.
          </p>
        </CardContent>
      </Card>
    </PageShell>
  )
}
