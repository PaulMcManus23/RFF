import { Link } from '@tanstack/react-router'
import { CalendarClock } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'

/** Shown by pages that need played rounds while a season is still being set up or drafted. */
export function NotStarted({ message }: { message: string }) {
  return (
    <Card>
      <CardContent className='flex flex-wrap items-center gap-3 text-sm'>
        <CalendarClock className='size-5 text-primary' />
        <span>{message}</span>
        <Link to='/draft' className='text-primary hover:underline'>
          Go to the draft
        </Link>
      </CardContent>
    </Card>
  )
}
