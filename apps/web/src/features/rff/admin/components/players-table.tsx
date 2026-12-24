import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PlayerName } from '../../components/player-name'
import type { PlayersAdminVm } from '../use-players-admin'

export function PlayersFilters({ filters }: { filters: PlayersAdminVm['filters'] }) {
  return (
    <div className='flex w-full flex-wrap items-center gap-2'>
      <Input value={filters.search} onChange={(e) => filters.setSearch(e.target.value)} placeholder='Search player' className='sm:w-56' aria-label='Search player' />
      <Select value={filters.club} onValueChange={filters.setClub}>
        <SelectTrigger className='w-32' aria-label='Club'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value='all'>All clubs</SelectItem>
          {filters.clubs.map((c) => (
            <SelectItem key={c} value={c}>
              {c}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={filters.status} onValueChange={filters.setStatus}>
        <SelectTrigger className='w-36' aria-label='Status'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {filters.statuses.map((s) => (
            <SelectItem key={s.value} value={s.value}>
              {s.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span className='ms-auto text-sm text-muted-foreground'>{filters.count}</span>
    </div>
  )
}

const badge = {
  available: { variant: 'outline' as const, className: '' },
  listed: { variant: 'secondary' as const, className: '' },
  delisted: { variant: 'outline' as const, className: 'border-destructive/40 text-destructive' },
}

export function PlayersTable({ rows }: { rows: PlayersAdminVm['rows'] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Player</TableHead>
          <TableHead>Club</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.key}>
            <TableCell className={cn('font-medium', r.status === 'delisted' && 'text-muted-foreground line-through')}><PlayerName name={r.player} href={r.profileUrl} /></TableCell>
            <TableCell className='text-muted-foreground'>
              <span title={r.clubName}>{r.club}</span>
            </TableCell>
            <TableCell>
              <Badge variant={badge[r.status].variant} className={badge[r.status].className}>
                {r.label}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
