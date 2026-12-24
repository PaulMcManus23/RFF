import { Star, Timer, UserPlus } from 'lucide-react'
import type { PoolPlayer } from '@/lib/rff/list-rules'
import type { Season } from '@/lib/rff/types'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PlayerName } from '../../components/player-name'
import { useAvailablePlayers } from '../../lists/use-available-players'
import type { PersonalView } from '../use-personal-view'

type Props = {
  season: Season
  heading: string
  note: string
  canPick: boolean
  onChoose: (p: PoolPlayer) => void
  /** The coach's wish list, while their personal view is on. */
  wishes?: Pick<PersonalView['wishes'], 'isWished' | 'toggle'>
}

export function PickPanel({
  season,
  heading,
  note,
  canPick,
  onChoose,
  wishes,
}: Props) {
  const vm = useAvailablePlayers(season)
  return (
    <Card className='gap-3 xl:h-1/2 xl:min-h-96 xl:shrink-0 xl:@2xl:h-auto xl:@2xl:min-h-0 xl:@2xl:w-80'>
      <CardHeader>
        <CardTitle className='flex items-center gap-2'>
          <Timer className='size-5 text-primary' /> {heading}
        </CardTitle>
        <CardDescription>
          {note} {vm.total} players left.
        </CardDescription>
        <div className='flex gap-2 pt-2'>
          <Input
            value={vm.query}
            onChange={(e) => vm.setQuery(e.target.value)}
            placeholder='Search player'
            aria-label='Search player'
          />
          <Select value={vm.club} onValueChange={vm.setClub}>
            <SelectTrigger className='w-28' aria-label='Club'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>All clubs</SelectItem>
              {vm.clubs.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className='max-h-[28rem] overflow-auto xl:max-h-none xl:min-h-0 xl:flex-1'>
        <ul className='divide-y'>
          {vm.shown.map((p) => (
            <li
              key={`${p.player}|${p.club}`}
              className='flex items-center justify-between gap-2 py-1.5'
            >
              <span className='min-w-0'>
                <span className='block truncate font-medium'>
                  <PlayerName name={p.player} href={vm.profileUrl(p)} />
                </span>
                <span className='text-xs text-muted-foreground'>{p.club}</span>
              </span>
              <span className='flex items-center gap-1'>
                {wishes && (
                  <Button
                    variant='ghost'
                    size='icon'
                    className='size-8'
                    onClick={() => wishes.toggle(p)}
                    aria-pressed={wishes.isWished(p)}
                    aria-label={`Wish list: ${p.player}`}
                  >
                    <Star
                      className={cn(
                        wishes.isWished(p) && 'fill-primary text-primary'
                      )}
                    />
                  </Button>
                )}
                {canPick && (
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() => onChoose(p)}
                    aria-label={`Draft ${p.player}`}
                  >
                    <UserPlus /> Draft
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
        {vm.hidden > 0 && (
          <p className='pt-3 text-center text-xs text-muted-foreground'>
            {vm.hidden} more. Search to narrow it down.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
