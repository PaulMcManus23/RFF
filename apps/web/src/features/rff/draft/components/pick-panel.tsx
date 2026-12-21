import { Timer, UserPlus } from 'lucide-react'
import type { PoolPlayer } from '@/lib/rff/list-rules'
import type { Season } from '@/lib/rff/types'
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
import { useAvailablePlayers } from '../../lists/use-available-players'

type Props = {
  season: Season
  heading: string
  note: string | null
  overall: number
  round: number
  canPick: boolean
  onChoose: (p: PoolPlayer) => void
}

export function PickPanel({
  season,
  heading,
  note,
  overall,
  round,
  canPick,
  onChoose,
}: Props) {
  const vm = useAvailablePlayers(season)
  return (
    <Card className='gap-3'>
      <CardHeader>
        <CardTitle className='flex items-center gap-2'>
          <Timer className='size-5 text-primary' /> {heading}
        </CardTitle>
        <CardDescription>
          Pick {overall}, round {round}. {vm.total} players left.
          {note && ` ${note}`}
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
      <CardContent className='max-h-[28rem] overflow-auto'>
        <ul className='divide-y'>
          {vm.shown.map((p) => (
            <li
              key={`${p.player}|${p.club}`}
              className='flex items-center justify-between gap-2 py-1.5'
            >
              <span className='min-w-0'>
                <span className='block truncate font-medium'>{p.player}</span>
                <span className='text-xs text-muted-foreground'>{p.club}</span>
              </span>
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
