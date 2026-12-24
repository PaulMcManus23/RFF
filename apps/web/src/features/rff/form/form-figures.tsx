import { TrendingDown, TrendingUp } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { PlayerFormRow } from './use-player-form'

/** A player's points a game at each position. Opens their season. */
export function FormFigures({
  row,
  showGames = true,
  className,
}: {
  row: PlayerFormRow
  showGames?: boolean
  className?: string
}) {
  if (!row) return null
  if (row.missing !== null)
    return (
      <p className={cn('text-xs text-muted-foreground', className)}>
        {row.missing}
      </p>
    )
  return (
    <button
      type='button'
      onClick={row.open}
      className={cn(
        'relative flex flex-wrap items-center gap-1 rounded-sm text-start text-xs text-muted-foreground tabular-nums outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring',
        className
      )}
    >
      <span className='sr-only'>{row.openLabel}: </span>
      {row.cells.map((c) => (
        <span
          key={c.pos}
          className={cn(
            'rounded bg-muted px-1.5 py-0.5',
            c.on ? 'bg-primary text-primary-foreground' : 'text-foreground'
          )}
        >
          <span className='me-1 opacity-70'>{c.pos}</span>
          {c.value}
        </span>
      ))}
      {row.recent && (
        <span className='ms-1 inline-flex items-center gap-1'>
          {row.recent}
          {row.trend &&
            (row.trend.up ? (
              <TrendingUp
                className='size-3.5 text-emerald-700 dark:text-emerald-400'
                aria-label={row.trend.label}
              />
            ) : (
              <TrendingDown
                className='size-3.5 text-destructive'
                aria-label={row.trend.label}
              />
            ))}
        </span>
      )}
      {showGames && <span className='ms-1'>{row.games}</span>}
    </button>
  )
}
