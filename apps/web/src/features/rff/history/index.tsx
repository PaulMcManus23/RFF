import { Trophy } from 'lucide-react'
import { useSeason } from '@/lib/rff/use-season'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageShell } from '../components/page-shell'

export function HistoryPage() {
  const { data: season, isLoading, error } = useSeason()
  if (!season) return <PageShell title='History' loading={isLoading} error={error} />
  const tally = new Map<string, number>()
  for (const h of season.honourRoll) tally.set(h.winner, (tally.get(h.winner) ?? 0) + 1)
  const flags = [...tally.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const max = flags[0]?.[1] ?? 1
  const roll = [...season.honourRoll].reverse()

  return (
    <PageShell title='History' description={`The Enchilada Bowl since ${season.honourRoll[0]?.year}.`}>
      <div className='grid gap-4 lg:grid-cols-3'>
        <Card>
          <CardHeader>
            <CardTitle>Premierships</CardTitle>
          </CardHeader>
          <CardContent className='grid gap-2'>
            {flags.map(([name, n]) => (
              <div key={name} className='grid grid-cols-[5rem_1fr_1.5rem] items-center gap-2 text-sm'>
                <span className='truncate font-medium'>{name}</span>
                <span className='h-3 rounded-sm bg-muted'>
                  <span className='block h-full rounded-sm bg-primary' style={{ width: `${(n / max) * 100}%` }} />
                </span>
                <span className='text-end font-semibold tabular-nums'>{n}</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card className='lg:col-span-2'>
          <CardHeader>
            <CardTitle>Honour roll</CardTitle>
          </CardHeader>
          <CardContent className='max-h-[28rem] overflow-auto px-0 sm:px-6'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Year</TableHead>
                  <TableHead>Premier</TableHead>
                  <TableHead>Runner-up</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {roll.map((h, i) => (
                  <TableRow key={`${h.year}-${i}`}>
                    <TableCell className='tabular-nums'>{h.year}</TableCell>
                    <TableCell className='font-medium'>
                      <span className='inline-flex items-center gap-1.5'>
                        <Trophy className='size-3.5 text-amber-500' /> {h.winner}
                      </span>
                    </TableCell>
                    <TableCell className='text-muted-foreground'>{h.runnerUp ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
      <Card className='mt-4'>
        <CardHeader>
          <CardTitle>Highest scores in RFF history</CardTitle>
        </CardHeader>
        <CardContent className='px-0 sm:px-6'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className='w-10'>#</TableHead>
                <TableHead className='text-end'>Score</TableHead>
                <TableHead>Coach</TableHead>
                <TableHead>Year</TableHead>
                <TableHead>Round</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {season.records.slice(0, 15).map((r, i) => (
                <TableRow key={i}>
                  <TableCell className='text-muted-foreground'>{i + 1}</TableCell>
                  <TableCell className='text-end text-base font-bold tabular-nums'>{r.score}</TableCell>
                  <TableCell className='font-medium'>{r.coach}</TableCell>
                  <TableCell className='tabular-nums'>{r.year}</TableCell>
                  <TableCell className='text-muted-foreground'>{r.round}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </PageShell>
  )
}
