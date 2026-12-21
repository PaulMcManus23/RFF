import { CalendarPlus, Trophy } from 'lucide-react'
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
        <Button onClick={regular.make} disabled={!regular.canMake}>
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
        <Button onClick={finals.schedule} disabled={!finals.canSchedule}>
          <Trophy /> {finals.scheduleLabel}
        </Button>
      </CardFooter>
    </Card>
  )
}

type Week = FixtureAdminVm['draw'][number]

export function DrawList({ title, weeks }: { title: string; weeks: Week[] }) {
  return (
    <section className='mt-6'>
      <h2 className='mb-3 font-semibold'>{title}</h2>
      <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>
        {weeks.map((w) => (
          <Card key={w.key} className='gap-2 py-4'>
            <CardHeader className='px-4'>
              <CardTitle className='text-sm'>{w.title}</CardTitle>
            </CardHeader>
            <CardContent className='px-4'>
              <ul className='grid gap-1 text-sm text-muted-foreground'>
                {w.games.map((g) => (
                  <li key={g.key}>{g.label}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  )
}
