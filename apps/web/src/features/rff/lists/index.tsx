import { useState } from 'react'
import { useSeason } from '@/lib/rff/use-season'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CoachAvatar } from '../components/coach-avatar'
import { PageShell } from '../components/page-shell'

export function ListsPage() {
  const { data: season, isLoading, error } = useSeason()
  const [q, setQ] = useState('')
  if (!season) return <PageShell title='Lists' loading={isLoading} error={error} />
  const owned = new Set(Object.values(season.lists).flat().map((p) => `${p.player}|${p.club}`))
  const available = season.players.filter(
    (p) => !owned.has(`${p.player}|${p.club}`) && `${p.player} ${p.club}`.toLowerCase().includes(q.toLowerCase())
  )

  return (
    <PageShell title='Lists' description={`20 draft picks each, plus up to ${season.settings.changesAllowed} changes in the season.`}>
      <Tabs defaultValue='coaches'>
        <TabsList>
          <TabsTrigger value='coaches'>Coaches</TabsTrigger>
          <TabsTrigger value='available'>Available players</TabsTrigger>
        </TabsList>
        <TabsContent value='coaches' className='mt-4'>
          <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
            {season.coaches.map((c) => {
              const list = season.lists[c.id] ?? []
              const changes = list.filter((p) => p.change).length
              return (
                <Card key={c.id} className='gap-3'>
                  <CardHeader className='flex flex-row items-center gap-3'>
                    <CoachAvatar name={c.name} draftPosition={c.draftPosition} />
                    <div className='flex-1'>
                      <CardTitle>{c.name}</CardTitle>
                      <p className='text-xs text-muted-foreground'>Draft pick {c.draftPosition}</p>
                    </div>
                    <Badge variant={changes >= season.settings.changesAllowed ? 'destructive' : 'secondary'}>
                      {changes}/{season.settings.changesAllowed} changes
                    </Badge>
                  </CardHeader>
                  <CardContent>
                    <ol className='divide-y text-sm'>
                      {list.map((p) => (
                        <li key={p.pick} className='flex items-center gap-2 py-1'>
                          <span className='w-6 text-xs text-muted-foreground tabular-nums'>{p.pick}</span>
                          <span className='flex-1 truncate'>{p.player}</span>
                          <span className='text-xs text-muted-foreground'>{p.club}</span>
                        </li>
                      ))}
                    </ol>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </TabsContent>
        <TabsContent value='available' className='mt-4'>
          <Card>
            <CardHeader className='flex flex-row flex-wrap items-center justify-between gap-3'>
              <CardTitle>{available.length} undrafted players</CardTitle>
              <Input id='player-search' value={q} onChange={(e) => setQ(e.target.value)} placeholder='Search player or club' className='max-w-xs' />
            </CardHeader>
            <CardContent className='max-h-[32rem] overflow-auto'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Player</TableHead>
                    <TableHead>Club</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {available.slice(0, 200).map((p) => (
                    <TableRow key={`${p.player}|${p.club}`}>
                      <TableCell>{p.player}</TableCell>
                      <TableCell className='text-muted-foreground'>{p.club}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </PageShell>
  )
}
