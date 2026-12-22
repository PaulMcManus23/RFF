import { useEffect, useRef } from 'react'
import type { Coach } from '@/lib/rff/types'
import { cn } from '@/lib/utils'
import { Card, CardContent } from '@/components/ui/card'
import { CoachAvatar } from '../../components/coach-avatar'
import { coachBorder } from '../../components/coach-colours'
import type { BoardRow } from '../board'

type Props = {
  order: Coach[]
  rows: BoardRow[]
  /** Fill the space left, and keep the pick on the clock in view as the draft moves on. */
  follow?: boolean
}

export function DraftBoard({ order, rows, follow = false }: Props) {
  const onClock = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (follow)
      onClock.current?.scrollIntoView({ block: 'center', inline: 'center' })
  }, [follow, rows])
  return (
    <Card className={cn('py-0', follow && 'min-h-0 flex-1 overflow-hidden')}>
      <CardContent
        className={cn(
          'p-0',
          follow ? 'min-h-0 flex-1 overflow-auto' : 'overflow-x-auto'
        )}
      >
        <table className='w-full min-w-[56rem] border-collapse text-sm'>
          <thead
            className={cn(follow && 'sticky top-0 z-10 bg-card shadow-sm')}
          >
            <tr className='border-b'>
              <th className='w-12 p-2 text-start text-xs font-medium text-muted-foreground'>
                Rd
              </th>
              {order.map((c) => (
                <th key={c.id} className='p-2 text-start'>
                  <span className='flex items-center gap-2'>
                    <CoachAvatar
                      name={c.name}
                      draftPosition={c.draftPosition}
                      size='sm'
                    />
                    {c.name}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.round} className='border-b last:border-0'>
                <td className='p-2 text-xs text-muted-foreground tabular-nums'>
                  {row.round} <span aria-hidden>{row.arrow}</span>
                </td>
                {row.cells.map((cell, ci) => (
                  <td key={cell.key} className='p-1'>
                    {cell.pick ? (
                      <div
                        className={cn(
                          'rounded-md border-s-4 bg-muted/40 px-2 py-1',
                          coachBorder(order[ci].draftPosition)
                        )}
                      >
                        <div className='truncate font-medium'>
                          {cell.pick.player}
                        </div>
                        <div className='flex justify-between text-[11px] text-muted-foreground'>
                          <span>{cell.pick.club}</span>
                          <span>#{cell.overall}</span>
                        </div>
                        {cell.planned && (
                          <div className='truncate text-[11px] font-medium text-primary'>
                            {cell.planned}
                          </div>
                        )}
                      </div>
                    ) : cell.onClock ? (
                      <div
                        ref={onClock}
                        className='rounded-md border-2 border-dashed border-primary px-2 py-1 text-primary'
                        aria-current='step'
                      >
                        <div className='font-medium'>On the clock</div>
                        <div className='text-end text-[11px]'>
                          #{cell.overall}
                        </div>
                      </div>
                    ) : (
                      <div className='px-2 py-1 text-end text-[11px] text-muted-foreground/60'>
                        #{cell.overall}
                      </div>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  )
}
