import { ArrowLeftRight } from 'lucide-react'
import type { ListEntry } from '@/lib/rff/types'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export function ChangesCard({ changes, allowed }: { changes: ListEntry[]; allowed: number }) {
  return (
    <Card className='content-start'>
      <CardHeader>
        <CardTitle className='flex items-center gap-2'>
          <ArrowLeftRight className='size-4' /> Changes
        </CardTitle>
        <CardDescription>
          Swap a player for anyone not on a list and not delisted. Each swap uses one of your {allowed} changes and
          counts from the round you choose.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {changes.length === 0 ? (
          <p className='text-sm text-muted-foreground'>No changes yet.</p>
        ) : (
          <ol className='grid gap-3 text-sm'>
            {changes.map((p) => (
              <li key={p.pick} className='flex gap-3'>
                <Badge variant='secondary' className='h-6 tabular-nums'>
                  {p.pick}
                </Badge>
                <div className='min-w-0'>
                  <div className='font-medium'>{p.player}</div>
                  <div className='text-xs text-muted-foreground'>
                    {p.replaces ? `for ${p.replaces}` : 'replacement'}
                    {p.fromRound ? ` · from round ${p.fromRound}` : ''}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}
