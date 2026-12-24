import { UserPlus } from 'lucide-react'
import type { PoolPlayer } from '@/lib/rff/list-rules'
import type { Season } from '@/lib/rff/types'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PlayerName } from '../../components/player-name'
import { FormControls } from '../../form/form-controls'
import { FormFigures } from '../../form/form-figures'
import { PlayerFormDialog } from '../../form/player-form-dialog'
import { useAvailablePlayers } from '../use-available-players'

type Props = { season: Season; delistedCount: number; onPickUp?: (p: PoolPlayer) => void }

export function AvailablePlayersCard({ season, delistedCount, onPickUp }: Props) {
  const vm = useAvailablePlayers(season)
  return (
    <Card>
      <CardHeader className='flex flex-row flex-wrap items-center justify-between gap-3'>
        <div>
          <CardTitle>{vm.total} available players</CardTitle>
          <CardDescription>Not on any list. {delistedCount} delisted players are excluded.</CardDescription>
        </div>
        <div className='flex w-full gap-2 sm:w-auto'>
          <Input value={vm.query} onChange={(e) => vm.setQuery(e.target.value)} placeholder='Search player' className='sm:w-56' aria-label='Search player' />
          <Select value={vm.club} onValueChange={vm.setClub}>
            <SelectTrigger className='w-28' aria-label='Club'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>All clubs</SelectItem>
              {vm.clubs.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className='w-full empty:hidden'>
          <FormControls form={vm.form} />
        </div>
      </CardHeader>
      <CardContent className='max-h-[32rem] overflow-auto'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Player</TableHead>
              <TableHead>Club</TableHead>
              {onPickUp && <TableHead className='w-24' />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {vm.shown.map((p) => (
              <TableRow key={`${p.player}|${p.club}`}>
                <TableCell className='font-medium'>
                  <PlayerName name={p.player} href={vm.profileUrl(p)} />
                  <FormFigures row={vm.form.of(p)} className='mt-1 font-normal' />
                </TableCell>
                <TableCell className='text-muted-foreground'>{p.club}</TableCell>
                {onPickUp && (
                  <TableCell className='text-end'>
                    <Button variant='ghost' size='sm' onClick={() => onPickUp(p)}>
                      <UserPlus /> Pick up
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {vm.hidden > 0 && <p className='pt-3 text-center text-xs text-muted-foreground'>{vm.hidden} more. Search to narrow it down.</p>}
      </CardContent>
      <PlayerFormDialog info={vm.form.dialog} />
    </Card>
  )
}
