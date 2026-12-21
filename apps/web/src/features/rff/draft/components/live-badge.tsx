import { Radio, RefreshCw } from 'lucide-react'
import type { LiveStatus } from '@/lib/league/gateway'
import { Badge } from '@/components/ui/badge'

type Props = { status: LiveStatus; label: string }

export function LiveBadge({ status, label }: Props) {
  return (
    <Badge
      variant={status === 'live' ? 'default' : 'outline'}
      className='gap-1'
    >
      {status === 'live' ? (
        <Radio className='size-3' />
      ) : (
        <RefreshCw className='size-3' />
      )}{' '}
      {label}
    </Badge>
  )
}
