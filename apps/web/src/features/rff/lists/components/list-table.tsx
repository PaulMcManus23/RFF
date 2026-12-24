import { UserMinus } from 'lucide-react'
import type { ProfileUrl } from '@/lib/rff/afl-profile'
import { cn } from '@/lib/utils'
import type { ListEntry } from '@/lib/rff/types'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PlayerName } from '../../components/player-name'
import { FormFigures } from '../../form/form-figures'
import type { PlayerFormVm } from '../../form/use-player-form'
import { EntryStatus } from './entry-status'

type Props = { entries: ListEntry[]; canChange: boolean; profileUrl: ProfileUrl; form: PlayerFormVm; onDelist: (pick: string) => void }

export function ListTable({ entries, canChange, profileUrl, form, onDelist }: Props) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className='w-12 ps-6'>Pick</TableHead>
          <TableHead>Player</TableHead>
          <TableHead className='max-sm:hidden'>Club</TableHead>
          <TableHead className='max-sm:hidden'>Status</TableHead>
          <TableHead className='w-12 pe-6' />
        </TableRow>
      </TableHeader>
      <TableBody>
        {entries.map((p) => (
          <TableRow key={p.pick} className={cn(p.delisted && 'text-muted-foreground')}>
            <TableCell className={cn('ps-6 tabular-nums', p.change && 'font-semibold text-primary')}>{p.pick}</TableCell>
            <TableCell>
              <div className={cn('font-medium', p.delisted && 'line-through')}><PlayerName name={p.player} href={profileUrl(p)} /></div>
              <div className='text-xs text-muted-foreground sm:hidden'>
                {p.club} <EntryStatus entry={p} />
              </div>
              <FormFigures row={form.of(p)} className='mt-1' />
            </TableCell>
            <TableCell className='max-sm:hidden'>{p.club}</TableCell>
            <TableCell className='max-sm:hidden'>
              <EntryStatus entry={p} />
            </TableCell>
            <TableCell className='pe-6 text-end'>
              {!p.delisted && (
                <Button
                  variant='ghost'
                  size='sm'
                  disabled={!canChange}
                  onClick={() => onDelist(p.pick)}
                  aria-label={`Delist ${p.player}`}
                  title={canChange ? undefined : 'No changes left'}
                >
                  <UserMinus />
                  <span className='max-sm:hidden'>Delist</span>
                </Button>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
