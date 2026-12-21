import type { Coach } from '@/lib/rff/types'
import { cn } from '@/lib/utils'
import { Card, CardContent } from '@/components/ui/card'
import { CoachAvatar } from '../../components/coach-avatar'
import { coachBorder } from '../../components/coach-colours'
import type { BoardRow } from '../use-draft-page'

type Props = { order: Coach[]; rows: BoardRow[] }

export function DraftBoard({ order, rows }: Props) {
  return (
    <Card className='py-0'>
      <CardContent className='overflow-x-auto p-0'>
        <table className='w-full min-w-[56rem] border-collapse text-sm'>
          <thead>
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
                      </div>
                    ) : cell.onClock ? (
                      <div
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
