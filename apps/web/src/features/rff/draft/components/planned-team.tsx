import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { PersonalView } from '../use-personal-view'
import { PlayerJotting } from './player-jotting'

type Props = { positions: PersonalView['positions'] }

/** Who the coach has drafted, and where they plan to play each one. */
export function PlannedTeam({ positions }: Props) {
  return (
    <>
      <div className='px-4 pb-2'>
        <p className='text-sm text-muted-foreground'>
          Where you plan to play them. Only you can see this. Notes and the
          positions they could fill are saved in this browser only.
        </p>
        <ul className='flex flex-wrap gap-1.5 pt-2'>
          {positions.coverage.map((c) => (
            <li key={c.key}>
              <Badge variant={c.filled ? 'default' : 'outline'} title={c.name}>
                <span aria-hidden>{c.label}</span>
                <span className='sr-only'>{c.name}</span>
              </Badge>
            </li>
          ))}
        </ul>
      </div>
      <div className='min-h-0 flex-1 overflow-auto px-4 pb-3'>
        {positions.error && (
          <p className='text-sm text-destructive'>{positions.error}</p>
        )}
        {positions.players.length === 0 && (
          <p className='text-sm text-muted-foreground'>
            Players you draft show up here.
          </p>
        )}
        <ul className='divide-y'>
          {positions.players.map((p) => (
            <li key={p.key} className='py-1.5'>
              <div className='flex items-center justify-between gap-2'>
                <span className='min-w-0'>
                  <span className='block truncate font-medium'>{p.player}</span>
                  <span className='text-xs text-muted-foreground'>
                    {p.detail}
                  </span>
                </span>
                <Select
                  value={p.value}
                  onValueChange={(v) => void p.choose(v)}
                  disabled={!positions.ready || positions.busy}
                >
                  <SelectTrigger
                    size='sm'
                    className='w-40 shrink-0'
                    aria-label={`Position for ${p.player}`}
                    aria-busy={p.saving}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {positions.options.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <PlayerJotting jotting={p} />
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}
