import type { ListEntry } from '@/lib/rff/types'
import { Badge } from '@/components/ui/badge'

export function EntryStatus({ entry }: { entry: ListEntry }) {
  if (entry.delisted)
    return (
      <Badge variant='outline' className='border-destructive/40 text-destructive'>
        Delisted
      </Badge>
    )
  if (entry.change) return <Badge variant='secondary'>Change{entry.fromRound ? ` · R${entry.fromRound}` : ''}</Badge>
  return null
}
