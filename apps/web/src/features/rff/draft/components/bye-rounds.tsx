import { useState } from 'react'
import { cn } from '@/lib/utils'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import type { ByeRound, PersonalView } from '../use-personal-view'

/** The rounds with AFL byes. The ones that leave the coach short at a position stand out. */
export function ByeRounds({ byes }: { byes: PersonalView['positions']['byes'] }) {
  return (
    <div className='pt-3'>
      <p className='text-xs text-muted-foreground'>{byes.help}</p>
      {byes.rounds.length > 0 && (
        <ul aria-label='AFL byes' className='flex flex-wrap gap-1.5 pt-1.5'>
          {byes.rounds.map((r) => (
            <li key={r.key}>
              <ByeRoundChip round={r} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ByeRoundChip({ round }: { round: ByeRound }) {
  const [open, setOpen] = useState(false)
  return (
    <Tooltip open={open} onOpenChange={setOpen} disableHoverableContent>
      <TooltipTrigger asChild>
        <button
          type='button'
          aria-label={round.name}
          // A tap opens it too: there's no hovering on a phone. Radix would close it on a click.
          onClick={(e) => {
            e.preventDefault()
            setOpen(true)
          }}
          className={cn(
            'rounded-md border px-2 py-0.5 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring max-xl:py-1.5',
            round.short
              ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300'
              : 'text-muted-foreground'
          )}
        >
          {round.label}
          {round.short && <span className='ps-1.5'>{round.short}</span>}
        </button>
      </TooltipTrigger>
      <TooltipContent side='bottom' className='max-w-72 space-y-1 text-pretty'>
        <p className='font-semibold'>{round.title}</p>
        <p>{round.clubs}</p>
        {round.off && <p>{round.off}</p>}
        {round.shortages && <p>{round.shortages}</p>}
      </TooltipContent>
    </Tooltip>
  )
}
