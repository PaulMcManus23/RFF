import { ArrowDown, ArrowUp, Link2, MoreHorizontal, Pencil, Unlink2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CoachAvatar } from '../../components/coach-avatar'
import type { CoachesAdminVm } from '../use-coaches-admin'

type Props = { rows: CoachesAdminVm['rows']; inSetup: boolean; removeLabel: string }

export function CoachesTable({ rows, inSetup, removeLabel }: Props) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className='w-12 ps-6'>Pick</TableHead>
          <TableHead>Coach</TableHead>
          <TableHead className='max-md:hidden'>Sign-in</TableHead>
          <TableHead className='text-center'>Paid</TableHead>
          <TableHead className='text-center max-sm:hidden'>Admin</TableHead>
          <TableHead className='text-end max-sm:hidden'>Carried over</TableHead>
          <TableHead className='w-12 pe-6' />
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.coach.id}>
            <TableCell className='ps-6 font-semibold tabular-nums'>{r.coach.draftPosition}</TableCell>
            <TableCell>
              <div className='flex items-center gap-2'>
                <CoachAvatar name={r.coach.name} draftPosition={r.coach.draftPosition} size='sm' />
                <div className='min-w-0'>
                  <div className='font-medium'>{r.coach.name}</div>
                  {r.seen && <div className='text-xs text-muted-foreground max-md:whitespace-normal'>{r.seen}</div>}
                </div>
              </div>
            </TableCell>
            <TableCell className='max-md:hidden'>
              {r.coach.email ? (
                <span className='text-sm text-muted-foreground'>{r.coach.email}</span>
              ) : (
                <Button variant='link' size='sm' className='h-auto p-0' onClick={r.link}>
                  <Link2 /> Link sign-in
                </Button>
              )}
            </TableCell>
            <TableCell className='text-center'>
              <Switch checked={r.coach.paid} disabled={r.updating} onCheckedChange={r.togglePaid} aria-label={`${r.coach.name} paid`} />
            </TableCell>
            <TableCell className='text-center max-sm:hidden'>
              <Switch checked={!!r.coach.isAdmin} disabled={r.updating} onCheckedChange={r.toggleAdmin} aria-label={`${r.coach.name} admin`} />
            </TableCell>
            <TableCell className='text-end tabular-nums max-sm:hidden'>
              {r.owed ?? <span className='text-muted-foreground'>–</span>}
            </TableCell>
            <TableCell className='pe-6 text-end'>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant='ghost' size='icon' aria-label={`Actions for ${r.coach.name}`}>
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align='end'>
                  <DropdownMenuItem onClick={r.rename}>
                    <Pencil /> Rename
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={r.link}>
                    <Link2 /> {r.linkLabel}
                  </DropdownMenuItem>
                  {r.canReset && (
                    <DropdownMenuItem onClick={r.reset}>
                      <Unlink2 /> Reset sign-in
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem disabled={!r.canMoveUp} onClick={r.moveUp}>
                    <ArrowUp /> Earlier draft pick
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={!r.canMoveDown} onClick={r.moveDown}>
                    <ArrowDown /> Later draft pick
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant='destructive' disabled={!inSetup} onClick={r.remove}>
                    {removeLabel}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
