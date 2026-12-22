import { RotateCw } from 'lucide-react'
import { useRefreshData } from '@/lib/league/use-refresh-data'
import { Button } from '@/components/ui/button'

/** A page that couldn't load: what went wrong, and a way to try again. */
export function LoadError({ message }: { message: string }) {
  const { refresh, refreshing } = useRefreshData()
  return (
    <div className='flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 p-4'>
      <p className='text-destructive'>{message}</p>
      <Button variant='outline' onClick={refresh} disabled={refreshing}>
        <RotateCw /> Try again
      </Button>
    </div>
  )
}
