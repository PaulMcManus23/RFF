import { Link } from '@tanstack/react-router'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Copy, Crown, Flame, Medal, Target } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CoachName } from '../components/coach-avatar'
import { MatchCard } from '../components/match-card'
import { NotStarted } from '../components/not-started'
import { PageShell } from '../components/page-shell'
import { StatCard } from '../components/stat-card'
import { useLadderPage } from './use-ladder-page'

export function LadderPage() {
  const vm = useLadderPage()
  if (vm.state === 'loading') return <PageShell title='Ladder' loading={vm.isLoading} error={vm.error} />
  if (vm.state === 'not-started')
    return (
      <PageShell title='Ladder' description={vm.description}>
        <NotStarted message={vm.message} />
      </PageShell>
    )
  const { season, stats, rows, chart, chartFrom, latest } = vm

  return (
    <PageShell
      title='Ladder'
      description={vm.description}
      actions={
        <Button variant='outline' onClick={vm.copy}>
          <Copy /> Copy for chat
        </Button>
      }
    >
      <div className='grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4'>
        {stats.premiers && <StatCard title='Premiers' {...stats.premiers} icon={Crown} />}
        {stats.minor && <StatCard title='Minor premiers' {...stats.minor} icon={Medal} />}
        <StatCard title='Highest score' {...stats.highest} icon={Flame} />
        <StatCard title='Most SOWs' {...stats.sow} icon={Target} />
      </div>

      <div className='mt-4 grid gap-4 lg:grid-cols-7'>
        <Card className='lg:col-span-4'>
          <CardHeader>
            <CardTitle>Standings</CardTitle>
            <CardDescription>{vm.standingsNote}</CardDescription>
          </CardHeader>
          <CardContent className='px-0 sm:px-6'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className='w-8'>#</TableHead>
                  <TableHead>Coach</TableHead>
                  <TableHead className='text-end'>W–L–D</TableHead>
                  <TableHead className='hidden text-end sm:table-cell'>For</TableHead>
                  <TableHead className='hidden text-end md:table-cell'>Avg</TableHead>
                  <TableHead className='hidden text-end md:table-cell'>SOW</TableHead>
                  <TableHead className='hidden md:table-cell'>Last 5</TableHead>
                  <TableHead className='text-end'>Pts</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.coach.id} className={cn(r.cutLine && 'border-b-2 border-b-primary')}>
                    <TableCell className='font-medium text-muted-foreground'>{r.position}</TableCell>
                    <TableCell>
                      <CoachName name={r.coach.name} draftPosition={r.coach.draftPosition} />
                    </TableCell>
                    <TableCell className='text-end tabular-nums'>
                      {r.record}
                    </TableCell>
                    <TableCell className='hidden text-end tabular-nums sm:table-cell'>{r.pointsForLabel}</TableCell>
                    <TableCell className='hidden text-end tabular-nums md:table-cell'>{r.averageLabel}</TableCell>
                    <TableCell className='hidden text-end tabular-nums md:table-cell'>{r.sowLabel}</TableCell>
                    <TableCell className='hidden md:table-cell'>
                      <span className='flex gap-1'>
                        {r.lastFive.map((f, j) => (
                          <span
                            key={j}
                            className={cn(
                              'inline-flex size-5 items-center justify-center rounded text-[10px] font-bold',
                              f === 'W' && 'bg-emerald-600 text-white',
                              f === 'L' && 'bg-muted text-muted-foreground',
                              f === 'D' && 'bg-amber-500 text-white'
                            )}
                          >
                            {f}
                          </span>
                        ))}
                      </span>
                    </TableCell>
                    <TableCell className='text-end text-base font-bold tabular-nums'>{r.ladderPoints}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className='lg:col-span-3'>
          <CardHeader>
            <CardTitle>Average score</CardTitle>
            <CardDescription>Per game, regular season</CardDescription>
          </CardHeader>
          <CardContent className='h-80 ps-0'>
            <ResponsiveContainer width='100%' height='100%'>
              <BarChart data={chart} layout='vertical' margin={{ left: 8, right: 16 }}>
                <CartesianGrid horizontal={false} strokeDasharray='3 3' className='stroke-border' />
                <XAxis type='number' domain={[chartFrom, 'dataMax']} tickLine={false} axisLine={false} fontSize={12} />
                <YAxis type='category' dataKey='name' width={64} tickLine={false} axisLine={false} fontSize={12} />
                <Tooltip cursor={{ className: 'fill-muted' }} contentStyle={{ borderRadius: 8 }} />
                <Bar dataKey='avg' name='Average' radius={[0, 4, 4, 0]} className='fill-primary' />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className='mt-8 mb-3 flex items-baseline justify-between'>
        <h2 className='text-lg font-semibold'>{latest.heading}</h2>
        <Link to='/rounds' search={{ round: latest.round }} className='text-sm text-primary hover:underline'>
          All rounds
        </Link>
      </div>
      <div className='grid gap-4 md:grid-cols-2'>
        {latest.matches.map((m, i) => (
          <MatchCard key={i} season={season} match={m} sow={latest.sow} />
        ))}
      </div>
    </PageShell>
  )
}
