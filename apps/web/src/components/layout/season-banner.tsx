import { History } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useSeasonSwitcher } from './use-season-switcher'

/** A strip above every page while the app shows a season other than the current one. */
export function SeasonBanner() {
  const { away, backToCurrent } = useSeasonSwitcher()
  if (!away) return null
  return (
    <div
      role='status'
      className='flex flex-wrap items-center gap-x-3 gap-y-1 border-b bg-primary/10 px-4 py-2 text-sm'
    >
      <History className='size-4 text-primary' />
      <span>{away.message}</span>
      <Button variant='link' size='sm' className='h-auto p-0' onClick={backToCurrent}>
        {away.backLabel}
      </Button>
    </div>
  )
}
