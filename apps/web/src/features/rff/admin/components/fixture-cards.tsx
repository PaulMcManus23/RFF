import { CalendarClock, CalendarPlus, CloudDownload, Save, Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { FixtureAdminVm } from '../use-fixture-admin'

export function RegularSeasonCard({ regular }: { regular: FixtureAdminVm['regular'] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Regular season</CardTitle>
        <CardDescription>{regular.help}</CardDescription>
      </CardHeader>
      <CardContent className='grid gap-1.5'>
        <Label htmlFor='fixture-rounds'>Rounds</Label>
        <Input
          id='fixture-rounds'
          type='number'
          min={1}
          max={regular.max}
          inputMode='numeric'
          className='w-28'
          value={regular.rounds}
          disabled={regular.fixed}
          onChange={(e) => regular.setRounds(e.target.valueAsNumber)}
        />
        <p className='text-sm text-muted-foreground'>{regular.summary}</p>
      </CardContent>
      <CardFooter>
        <Button onClick={regular.make} disabled={!regular.canMake} loading={regular.making}>
          <CalendarPlus /> {regular.makeLabel}
        </Button>
      </CardFooter>
    </Card>
  )
}

export function FinalsCard({ finals }: { finals: FixtureAdminVm['finals'] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{finals.stageLabel}</CardTitle>
        <CardDescription>{finals.help}</CardDescription>
      </CardHeader>
      <CardContent className='grid gap-3'>
        {finals.showName && (
          <div className='grid gap-1.5'>
            <Label htmlFor='final-name'>Name</Label>
            <Input id='final-name' value={finals.name} onChange={(e) => finals.setName(e.target.value)} />
          </div>
        )}
        {finals.blocked && <p className='text-sm text-muted-foreground'>{finals.blocked}</p>}
      </CardContent>
      <CardFooter>
        <Button onClick={finals.schedule} disabled={!finals.canSchedule} loading={finals.scheduling}>
          <Trophy /> {finals.scheduleLabel}
        </Button>
      </CardFooter>
    </Card>
  )
}

type Week = FixtureAdminVm['draw'][number]

function WeekCard({ week }: { week: Week }) {
  return (
    <Card className='gap-3 py-4'>
      <CardHeader className='px-4'>
        <CardTitle className='text-sm'>{week.title}</CardTitle>
      </CardHeader>
      <CardContent className='grid gap-3 px-4'>
        <ul className='grid gap-1 text-sm text-muted-foreground'>
          {week.games.map((g) => (
            <li key={g.key}>{g.label}</li>
          ))}
        </ul>
        {week.byes && <p className='text-xs font-medium'>{week.byes}</p>}
        <div className='grid grid-cols-[5rem_minmax(0,1fr)] gap-2'>
          <div className='grid gap-1'>
            <Label htmlFor={week.aflRound.id} className='text-xs'>
              {week.aflRound.label}
            </Label>
            <Input
              id={week.aflRound.id}
              type='number'
              min={0}
              inputMode='numeric'
              value={week.aflRound.value}
              onChange={(e) => week.aflRound.set(e.target.valueAsNumber)}
            />
          </div>
          <div className='grid gap-1'>
            <Label htmlFor={week.locksAt.id} className='text-xs'>
              {week.locksAt.label}
            </Label>
            <Input id={week.locksAt.id} type='datetime-local' value={week.locksAt.value} onChange={(e) => week.locksAt.set(e.target.value)} />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export function DrawList({ title, weeks }: { title: string; weeks: Week[] }) {
  return (
    <section className='mt-6'>
      <h2 className='mb-3 font-semibold'>{title}</h2>
      <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>
        {weeks.map((w) => (
          <WeekCard key={w.key} week={w} />
        ))}
      </div>
    </section>
  )
}

export function ByesBar({ byes }: { byes: FixtureAdminVm['byes'] }) {
  if (!byes.show) return null
  return (
    <div className='mt-6 flex flex-wrap items-center gap-3'>
      <p className='me-auto max-w-prose text-sm text-muted-foreground'>{byes.help}</p>
      <Button variant='outline' onClick={byes.load} loading={byes.loading}>
        <CloudDownload /> Fetch AFL byes
      </Button>
    </div>
  )
}

export function LockoutBar({ lockouts }: { lockouts: FixtureAdminVm['lockouts'] }) {
  return (
    <div className='mt-6 flex flex-wrap items-center gap-3'>
      <p className='me-auto max-w-prose text-sm text-muted-foreground'>{lockouts.help}</p>
      <Button variant='outline' onClick={lockouts.fill} disabled={!lockouts.canFill}>
        <CalendarClock /> Fill weekly
      </Button>
      <Button onClick={lockouts.save} disabled={!lockouts.canSave} loading={lockouts.saving}>
        <Save /> {lockouts.saveLabel}
      </Button>
    </div>
  )
}
