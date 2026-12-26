import { Loader2 } from 'lucide-react'
import { useWakingUpOnPage } from '@/lib/league/use-waking-up-notice'

type Props = { title: string; message: string }

/**
 * A spinner that says what the app is doing, for a wait before there's a page to outline. If the
 * database turns out to be asleep it says so itself, in place of the toast.
 */
export function LoadingNotice(props: Props) {
  const { title, message } = useWakingUpOnPage() ?? props
  return (
    <div role='status' className='flex min-h-[50svh] flex-col items-center justify-center gap-1 text-center'>
      <Loader2 className='mb-3 size-10 animate-spin text-primary' aria-hidden='true' />
      <p className='font-medium'>{title}</p>
      <p className='max-w-sm text-sm text-balance text-muted-foreground'>{message}</p>
    </div>
  )
}
