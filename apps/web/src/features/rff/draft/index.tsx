import { Radio, Timer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSeason } from '@/lib/league/hooks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { CoachAvatar } from '../components/coach-avatar'
import { coachBorder } from '../components/coach-colours'
import { PageShell } from '../components/page-shell'

/**
 * Draft board. The live version will stream picks over SignalR; this preview
 * rebuilds the 2026 snake draft from each coach's list (rows 1–20 = draft rounds).
 */
export function DraftPage() {
  const { data: season, isLoading, error } = useSeason()
  if (!season) return <PageShell title='Draft' loading={isLoading} error={error} />
  const order = [...season.coaches].sort((a, b) => a.draftPosition - b.draftPosition)
  const rounds = Array.from({ length: 20 }, (_, i) => i + 1)
  const n = order.length

  return (
    <PageShell
      title={`${season.season} draft`}
      description={`Snake order: 1 to ${season.coaches.length}, then ${season.coaches.length} to 1. Rebuilt from the final lists.`}
      actions={
        <div className='flex flex-wrap items-center gap-2'>
          <Badge variant='outline' className='gap-1'>
            <Radio className='size-3' /> Live draft uses SignalR
          </Badge>
          <Button disabled>
            <Timer /> Start {season.season + 1} draft
          </Button>
        </div>
      }
    >
      <Card className='py-0'>
        <CardContent className='overflow-x-auto p-0'>
          <table className='w-full min-w-[56rem] border-collapse text-sm'>
            <thead>
              <tr className='border-b'>
                <th className='w-12 p-2 text-start text-xs font-medium text-muted-foreground'>Rd</th>
                {order.map((c) => (
                  <th key={c.id} className='p-2 text-start'>
                    <span className='flex items-center gap-2'>
                      <CoachAvatar name={c.name} draftPosition={c.draftPosition} size='sm' />
                      {c.name}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rounds.map((rd) => (
                <tr key={rd} className='border-b last:border-0'>
                  <td className='p-2 text-xs text-muted-foreground tabular-nums'>
                    {rd} <span aria-hidden>{rd % 2 ? '→' : '←'}</span>
                  </td>
                  {order.map((c, ci) => {
                    const p = season.lists[c.id]?.find((x) => x.pick === String(rd))
                    const pickInRound = rd % 2 ? ci + 1 : n - ci
                    const overall = (rd - 1) * n + pickInRound
                    return (
                      <td key={c.id} className='p-1'>
                        {p && (
                          <div className={cn('rounded-md border-s-4 bg-muted/40 px-2 py-1', coachBorder(c.draftPosition))}>
                            <div className='truncate font-medium'>{p.player}</div>
                            <div className='flex justify-between text-[11px] text-muted-foreground'>
                              <span>{p.club}</span>
                              <span>#{overall}</span>
                            </div>
                          </div>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </PageShell>
  )
}
