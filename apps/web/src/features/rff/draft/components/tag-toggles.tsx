import { cn } from '@/lib/utils'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import type { TagToggle } from '../use-personal-view'

/** A button for each position or other tag, any number of them on. Each says what it means in a tooltip. */
export function TagToggles({
  label,
  toggles,
}: {
  label: string
  toggles: TagToggle[]
}) {
  return (
    <div role='group' aria-label={label} className='flex gap-1'>
      {toggles.map((t) => (
        // Closes when the pointer leaves the button, so it never sits in the way of Draft.
        <Tooltip key={t.code} delayDuration={300} disableHoverableContent>
          <TooltipTrigger asChild>
            <button
              type='button'
              aria-pressed={t.on}
              aria-label={t.name}
              onClick={t.toggle}
              className={cn(
                'size-7 rounded-md border text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring max-xl:size-9',
                t.on
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              )}
            >
              {t.code}
            </button>
          </TooltipTrigger>
          <TooltipContent>{t.tip}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  )
}
