import { ClipboardList } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { PersonalView } from '../use-personal-view'

type Props = { positions: PersonalView['positions'] }

/** Who the coach has drafted, and where they plan to play each one. */
export function PlannedTeam({ positions }: Props) {
  return (
    <Card className='gap-3'>
      <CardHeader>
        <CardTitle className='flex items-center gap-2'>
          <ClipboardList className='size-5 text-primary' /> My players
        </CardTitle>
        <CardDescription>
          Where you plan to play them. Only you can see this.
        </CardDescription>
        <ul className='flex flex-wrap gap-1.5 pt-1'>
          {positions.coverage.map((c) => (
            <li key={c.key}>
              <Badge variant={c.filled ? 'default' : 'outline'} title={c.name}>
                <span aria-hidden>{c.label}</span>
                <span className='sr-only'>{c.name}</span>
              </Badge>
            </li>
          ))}
        </ul>
      </CardHeader>
      <CardContent className='max-h-[28rem] overflow-auto'>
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
            <li
              key={p.key}
              className='flex items-center justify-between gap-2 py-1.5'
            >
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
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
