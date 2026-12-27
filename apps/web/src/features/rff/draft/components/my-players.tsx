import { Badge } from '@/components/ui/badge'
import type { PersonalView } from '../use-personal-view'
import { ByeRounds } from './bye-rounds'
import { PlayerJotting } from './player-jotting'

type Props = { positions: PersonalView['positions'] }

/** Who the coach has drafted, and the positions each one could fill. */
export function MyPlayers({ positions }: Props) {
  return (
    <>
      <div className='px-4 pb-2'>
        <p className='text-sm text-muted-foreground'>
          The positions each player could fill.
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
        <ByeRounds byes={positions.byes} />
      </div>
      <div className='min-h-0 flex-1 overflow-auto px-4 pb-3'>
        {positions.players.length === 0 && (
          <p className='text-sm text-muted-foreground'>
            Players you draft show up here.
          </p>
        )}
        <ul className='divide-y'>
          {positions.players.map((p) => (
            <li key={p.key} className='py-1.5'>
              <span className='block truncate font-medium'>{p.player}</span>
              <span className='text-xs text-muted-foreground'>{p.detail}</span>
              <PlayerJotting jotting={p} />
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}
