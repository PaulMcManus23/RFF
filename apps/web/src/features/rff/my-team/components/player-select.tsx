import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { MyTeamVm } from '../use-my-team'

type SlotVm = MyTeamVm['emergencies']['slots'][number]

/** One spot in the team: who's in it, and who could be, with how they've gone in that position. */
export function PlayerSelect({ slot }: { slot: SlotVm }) {
  return (
    <Select value={slot.value} onValueChange={slot.onChange}>
      <SelectTrigger id={slot.id} aria-label={slot.label} className='w-full'>
        <SelectValue placeholder={slot.placeholder}>
          {slot.picked && (
            <>
              <Name option={slot.picked} />
              {slot.picked.figures && <span className='text-xs text-muted-foreground tabular-nums'>avg {slot.picked.figures.average}</span>}
            </>
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {slot.figuresTitle && (
            <SelectLabel className='flex items-end gap-2 pe-8 text-xs'>
              <span className='me-auto'>{slot.figuresTitle}</span>
              <span className='w-10 text-end'>Avg</span>
              <span className='w-10 text-end'>Last 5</span>
            </SelectLabel>
          )}
          {slot.options.map((o) => (
            <SelectItem key={o.value} value={o.value} disabled={o.disabled} className='*:[span]:last:w-full'>
              <Name option={o} />
              {!o.bye && o.figures?.few && <span className='shrink-0 text-xs text-muted-foreground'>{o.figures.few}</span>}
              <Figures option={o} titled={slot.figuresTitle !== null} />
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

type Option = SlotVm['options'][number]

function Name({ option }: { option: Option }) {
  return (
    <span className='truncate'>
      {option.player} <span className='text-muted-foreground'>{option.club}</span>
    </span>
  )
}

function Figures({ option, titled }: { option: Option; titled: boolean }) {
  if (option.bye) return <span className='ms-auto text-xs font-medium'>Bye</span>
  if (!titled) return null
  return (
    <span className='ms-auto flex gap-2 tabular-nums'>
      <span className='w-10 text-end'>{option.figures?.average ?? '–'}</span>
      <span className='w-10 text-end text-muted-foreground'>{option.figures?.recent ?? '–'}</span>
    </span>
  )
}
