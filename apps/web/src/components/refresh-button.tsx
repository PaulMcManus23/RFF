import { RefreshCw } from 'lucide-react'
import { useRefreshData } from '@/lib/league/use-refresh-data'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

/** Reloads what's on screen: the installed app has no browser reload button. */
export function RefreshButton() {
  const { refresh, refreshing } = useRefreshData()
  return (
    <Button variant='ghost' size='icon' className='rounded-full' aria-label='Refresh' title='Refresh' onClick={refresh}>
      <RefreshCw className={cn('size-[1.2rem]', refreshing && 'animate-spin')} />
    </Button>
  )
}
