import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import type { MyTeamVm } from '../use-my-team'

/** An admin's choice of whose team, and everyone's way from one round to the next. */
export function TeamPickers({ coach, round }: { coach: MyTeamVm['coachPicker']; round: MyTeamVm['roundPicker'] }) {
  if (!coach && !round) return null
  return (
    <div className='mb-4 flex flex-wrap gap-3'>
      {coach && (
        <Field id='team-coach' label='Coach'>
          <Select value={coach.value} onValueChange={coach.onChange}>
            <SelectTrigger id='team-coach' className='min-w-48'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {coach.options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      {round && (
        <Field id='team-round' label='Round' className='max-sm:w-full'>
          <div className='flex items-center gap-2'>
            <Button variant='outline' size='icon' disabled={!round.previous} onClick={round.previous ?? undefined} aria-label='Previous round'>
              <ChevronLeft />
            </Button>
            <Select value={round.value} onValueChange={round.onChange}>
              <SelectTrigger id='team-round' className='w-60 max-sm:flex-1'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {round.options.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label} <span className='text-xs text-muted-foreground'>{o.note}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant='outline' size='icon' disabled={!round.next} onClick={round.next ?? undefined} aria-label='Next round'>
              <ChevronRight />
            </Button>
          </div>
        </Field>
      )}
    </div>
  )
}

function Field({ id, label, className, children }: { id: string; label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('grid gap-1.5', className)}>
      <label htmlFor={id} className='text-xs text-muted-foreground'>
        {label}
      </label>
      {children}
    </div>
  )
}
