import { cn } from '@/lib/utils'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { PlayerFormVm } from './use-player-form'

/** Sorting a list by form, and how many games it takes to be ranked. */
export function FormControls({ form }: { form: PlayerFormVm }) {
  if (form.error)
    return <p className='text-xs text-muted-foreground'>{form.error}</p>
  if (!form.available) return null
  return (
    <div className='grid min-w-0 gap-1.5'>
      <div
        role='group'
        aria-label='Sort by'
        className='flex h-9 min-w-0 rounded-lg bg-muted p-0.75'
      >
        {form.sort.options.map((o) => (
          <button
            key={o.value}
            type='button'
            title={o.title}
            aria-label={o.title}
            aria-pressed={o.value === form.sort.value}
            onClick={() => form.sort.onChange(o.value)}
            className={cn(
              'flex-1 rounded-md px-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring',
              o.value === form.sort.value
                ? 'bg-background shadow-sm dark:bg-input/60'
                : 'text-muted-foreground'
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      <div className='flex items-center justify-between gap-2'>
        <p className='text-xs text-muted-foreground'>{form.note}</p>
        <Select
          value={form.minimum.value}
          onValueChange={form.minimum.onChange}
        >
          <SelectTrigger
            size='sm'
            className='w-32 shrink-0'
            aria-label='Fewest games to be ranked'
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {form.minimum.options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}
