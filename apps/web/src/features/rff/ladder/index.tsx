import { Link } from '@tanstack/react-router'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Crown, Flame, Medal, Target } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ladder, matchResult, placings, scoreOfTheWeek } from '@/lib/rff/compute'
import { useSeason } from '@/lib/league/hooks'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CoachName } from '../components/coach-avatar'
import { MatchCard } from '../components/match-card'
import { PageShell } from '../components/page-shell'
import { StatCard } from '../components/stat-card'

const fmt = (n: number) => n.toLocaleString('en-AU')

export function LadderPage() {
  const { data: season, isLoading, error } = useSeason()
  if (!season) return <PageShell title='Ladder' loading={isLoading} error={error} />

  const rows = ladder(season)
  const regular = season.rounds.filter((r) => r.stage === 'regular')
  const place = placings(season)
  const name = (id?: string) => season.coaches.find((c) => c.id === id)?.name ?? '—'
  const allScores = regular.flatMap((r) =>
    r.matches.flatMap((m) => {
      const x = matchResult(m, season.settings.teamScoring)
      return [
        { coach: m.home, score: x.homeTotal, round: r.round },
        { coach: m.away, score: x.awayTotal, round: r.round },
      ]
    })
  )
  const best = allScores.reduce((a, b) => (b.score > a.score ? b : a))
  const sowLeader = [...rows].sort((a, b) => b.sow - a.sow)[0]
  const last = season.rounds[season.rounds.length - 1]
  const lastRegular = regular[regular.length - 1]
  const lastSow = scoreOfTheWeek(lastRegular, season.settings.teamScoring).map((s) => s.coach)
  const chart = rows.map((r) => ({ name: r.coach.name, avg: Math.round(r.average * 10) / 10 }))

  return (
    <PageShell
      title='Ladder'
      description={`Season ${season.season} · after round ${lastRegular.round} · top 4 make the finals`}
    >
      <div className='grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4'>
        <StatCard title='Premiers' value={name(place.first)} detail={`Beat ${name(place.second)} in the ${last.name}`} icon={Crown} />
        <StatCard title='Minor premiers' value={rows[0].coach.name} detail={`${rows[0].ladderPoints} pts · ${rows[0].won}–${rows[0].lost}${rows[0].drawn ? `–${rows[0].drawn}` : ''}`} icon={Medal} />
        <StatCard title='Highest score' value={best.score} detail={`${name(best.coach)}, round ${best.round}`} icon={Flame} />
        <StatCard title='Most SOWs' value={sowLeader.sow} detail={rows.filter((r) => r.sow === sowLeader.sow).map((r) => r.coach.name).join(', ')} icon={Target} />
      </div>

      <div className='mt-4 grid gap-4 lg:grid-cols-7'>
        <Card className='lg:col-span-4'>
          <CardHeader>
            <CardTitle>Standings</CardTitle>
            <CardDescription>Win 4, draw 2. Level on points goes to points for.</CardDescription>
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
                {rows.map((r, i) => (
                  <TableRow key={r.coach.id} className={cn(i === 3 && 'border-b-2 border-b-primary')}>
                    <TableCell className='font-medium text-muted-foreground'>{i + 1}</TableCell>
                    <TableCell>
                      <CoachName name={r.coach.name} draftPosition={r.coach.draftPosition} />
                    </TableCell>
                    <TableCell className='text-end tabular-nums'>
                      {r.won}–{r.lost}–{r.drawn}
                    </TableCell>
                    <TableCell className='hidden text-end tabular-nums sm:table-cell'>{fmt(r.pointsFor)}</TableCell>
                    <TableCell className='hidden text-end tabular-nums md:table-cell'>{r.average.toFixed(1)}</TableCell>
                    <TableCell className='hidden text-end tabular-nums md:table-cell'>{r.sow}</TableCell>
                    <TableCell className='hidden md:table-cell'>
                      <span className='flex gap-1'>
                        {r.form.slice(-5).map((f, j) => (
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
                <XAxis type='number' domain={[150, 'dataMax']} tickLine={false} axisLine={false} fontSize={12} />
                <YAxis type='category' dataKey='name' width={64} tickLine={false} axisLine={false} fontSize={12} />
                <Tooltip cursor={{ className: 'fill-muted' }} contentStyle={{ borderRadius: 8 }} />
                <Bar dataKey='avg' name='Average' radius={[0, 4, 4, 0]} className='fill-primary' />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className='mt-8 mb-3 flex items-baseline justify-between'>
        <h2 className='text-lg font-semibold'>Round {lastRegular.round} results</h2>
        <Link to='/rounds' search={{ round: lastRegular.round }} className='text-sm text-primary hover:underline'>
          All rounds
        </Link>
      </div>
      <div className='grid gap-4 md:grid-cols-2'>
        {lastRegular.matches.map((m, i) => (
          <MatchCard key={i} season={season} match={m} sow={lastSow} />
        ))}
      </div>
    </PageShell>
  )
}
