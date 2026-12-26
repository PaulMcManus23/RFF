import { Loader2 } from 'lucide-react'

type Props = { title: string; message: string }

/** A spinner that says what the app is doing, for a wait before there's a page to outline. */
export function LoadingNotice({ title, message }: Props) {
  return (
    <div role='status' className='flex min-h-[50svh] flex-col items-center justify-center gap-1 text-center'>
      <Loader2 className='mb-3 size-10 animate-spin text-primary' aria-hidden='true' />
      <p className='font-medium'>{title}</p>
      <p className='text-sm text-muted-foreground'>{message}</p>
    </div>
  )
}
