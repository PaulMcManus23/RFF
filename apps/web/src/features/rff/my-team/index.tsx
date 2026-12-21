import { useMemo, useState } from 'react'
import { Clock, Lock, RotateCcw, Save } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { positionLabel, scoringRule } from '@/lib/rff/compute'
import type { Slot, SlotCode } from '@/lib/rff/types'
import { useSeason } from '@/lib/league/hooks'
import { useAuthStore } from '@/stores/auth-store'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { PageShell } from '../components/page-shell'

const key = (p: { player: string; club: string | null }) => `${p.player}|${p.club}`

export function MyTeamPage() {
  const { data: season, isLoading, error } = useSeason()
  const session = useAuthStore((s) => s.session)
  const coachId = session?.coachId ?? ''

  // Start from the coach's last named team (rule 2.6: it stands if no new team is submitted).
  const lastTeam = useMemo<Slot[]>(() => {
    if (!season) return []
    for (const r of [...season.rounds].reverse())
      for (const m of r.matches) {
        if (m.home === coachId) return m.homeLineup
        if (m.away === coachId) return m.awayLineup
      }
    return season.settings.slots.map((pos) => ({ pos, player: '', club: null, points: null }))
  }, [season, coachId])
  const [picks, setPicks] = useState<string[] | null>(null)

  if (!season) return <PageShell title='My team' loading={isLoading} error={error} />
  const list = (season.lists[coachId] ?? []).filter((p) => !p.delisted)
  const current = picks ?? lastTeam.map((s) => (s.player ? key(s) : ''))
  const chosen = new Set(current.filter(Boolean))
  const dirty = picks !== null
  const complete = current.every(Boolean)

  const set = (i: number, v: string) => {
    const next = [...current]
    next[i] = v
    setPicks(next)
  }
  const groups: { title: string; codes: SlotCode[] }[] = [
    { title: 'Starting eight', codes: ['F', 'M', 'T', 'R'] },
    { title: 'Emergencies', codes: ['EF', 'EM', 'ET', 'ER'] },
  ]

  return (
    <PageShell
      title='My team'
      description={`Round 1, ${season.season + 1} · pick from your list`}
      actions={
        <div className='flex flex-wrap items-center gap-2'>
          <Badge variant='outline' className='gap-1 py-1'>
            <Clock className='size-3.5' /> Locks at first bounce
          </Badge>
          <Button variant='outline' disabled={!dirty} onClick={() => setPicks(null)}>
            <RotateCcw /> Reset
          </Button>
          <Button
            disabled={!dirty || !complete}
            onClick={() => {
              toast.success('Team saved (preview: not sent anywhere yet)')
              setPicks(null)
            }}
          >
            <Save /> Save team
          </Button>
        </div>
      }
    >
      <div className='grid gap-4 lg:grid-cols-3'>
        {groups.map((g) => (
          <Card key={g.title} className={cn(g.codes[0] === 'F' && 'lg:col-span-2')}>
            <CardHeader>
              <CardTitle>{g.title}</CardTitle>
              <CardDescription>
                {g.codes[0] === 'F'
                  ? 'Three forwards, three mids, a tackler and a ruck.'
                  : 'An emergency only scores if a starter in the same position does not play.'}
              </CardDescription>
            </CardHeader>
            <CardContent className={cn('grid gap-3', g.codes[0] === 'F' && 'sm:grid-cols-2')}>
              {lastTeam.map((slot, i) =>
                g.codes.includes(slot.pos) ? (
                  <label key={i} className='grid gap-1.5'>
                    <span className='flex items-center justify-between text-xs text-muted-foreground'>
                      <span>
                        <span className='me-1.5 inline-block w-7 rounded border text-center font-semibold text-foreground'>{slot.pos}</span>
                        {positionLabel[slot.pos]}
                      </span>
                      {slot.pos.length === 1 && <span>{scoringRule[slot.pos]}</span>}
                    </span>
                    <Select value={current[i]} onValueChange={(v) => set(i, v)}>
                      <SelectTrigger id={`slot-${i}`} className='w-full'>
                        <SelectValue placeholder='Pick a player' />
                      </SelectTrigger>
                      <SelectContent>
                        {list.map((p) => {
                          const k = key(p)
                          return (
                            <SelectItem key={k} value={k} disabled={chosen.has(k) && current[i] !== k}>
                              {p.player} <span className='text-muted-foreground'>{p.club}</span>
                            </SelectItem>
                          )
                        })}
                      </SelectContent>
                    </Select>
                  </label>
                ) : null
              )}
            </CardContent>
          </Card>
        ))}
      </div>
      <p className='mt-4 flex items-center gap-1.5 text-xs text-muted-foreground'>
        <Lock className='size-3.5' /> Other coaches can't see your team until the round locks.
      </p>
    </PageShell>
  )
}
