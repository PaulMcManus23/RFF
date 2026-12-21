import { cn } from '@/lib/utils'

/** One bar per allowed change; filled bars are used. */
export function ChangesMeter({ used, allowed }: { used: number; allowed: number }) {
  return (
    <div className='flex w-full gap-1' role='img' aria-label={`${used} of ${allowed} changes used`}>
      {Array.from({ length: allowed }, (_, i) => (
        <span key={i} className={cn('h-1.5 flex-1 rounded-full', i < used ? 'bg-primary' : 'bg-muted')} />
      ))}
    </div>
  )
}
