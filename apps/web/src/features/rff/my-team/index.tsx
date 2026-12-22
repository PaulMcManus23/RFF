import { Clock, Info, Lock, RotateCcw, Save } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { PageShell } from '../components/page-shell'
import { useMyTeam, type MyTeamVm } from './use-my-team'

export function MyTeamPage() {
  const vm = useMyTeam()
  if (!vm.ready) return <PageShell title='My team' loading={vm.isLoading} error={vm.error} />
  if (!vm.open)
    return (
      <PageShell title={vm.title} description={vm.message}>
        <TeamPickers coach={vm.coachPicker} round={null} />
      </PageShell>
    )
  return (
    <PageShell
      title={vm.title}
      description={vm.description}
      actions={
        <div className='flex flex-wrap items-center gap-2'>
          <Badge variant='outline' className='gap-1 py-1'>
            <Clock className='size-3.5' /> Locks at first bounce
          </Badge>
          <Button variant='outline' disabled={!vm.canReset} onClick={vm.reset}>
            <RotateCcw /> Reset
          </Button>
          <Button disabled={!vm.canSave} onClick={vm.save} loading={vm.saving}>
            <Save /> Save team
          </Button>
        </div>
      }
    >
      <TeamPickers coach={vm.coachPicker} round={vm.roundPicker} />
      <Alert className='mb-4'>
        <Info />
        <AlertDescription>{vm.status}</AlertDescription>
      </Alert>
      {/* The emergencies sit beside the starters when there's room, else below them as one group. */}
      <div className='grid gap-4 2xl:grid-cols-3'>
        <Card className='2xl:col-span-2'>
          <CardHeader>
            <CardTitle>{vm.starters.title}</CardTitle>
            <CardDescription>{vm.starters.description}</CardDescription>
          </CardHeader>
          <CardContent className='grid gap-5 sm:grid-cols-2'>
            {vm.starters.rows.map((row) => (
              <PositionRow key={row.key} row={row} />
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{vm.emergencies.title}</CardTitle>
            <CardDescription>{vm.emergencies.description}</CardDescription>
          </CardHeader>
          <CardContent className='grid gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-1'>
            {vm.emergencies.slots.map((slot) => (
              <label key={slot.key} className='grid gap-1.5'>
                <span className='text-xs text-muted-foreground'>
                  <PosBadge pos={slot.pos} />
                  {slot.label}
                </span>
                <PlayerSelect slot={slot} />
              </label>
            ))}
          </CardContent>
        </Card>
      </div>
      <p className='mt-4 flex items-center gap-1.5 text-xs text-muted-foreground'>
        <Lock className='size-3.5' /> {vm.privacy}
      </p>
    </PageShell>
  )
}

type Picker = { value: string; options: { value: string; label: string }[]; onChange: (v: string) => void } | null

/** An admin's choice of whose team, and which round. */
function TeamPickers({ coach, round }: { coach: Picker; round: Picker }) {
  if (!coach && !round) return null
  return (
    <div className='mb-4 flex flex-wrap gap-3'>
      {coach && <PickerField id='team-coach' label='Coach' picker={coach} />}
      {round && <PickerField id='team-round' label='Round' picker={round} />}
    </div>
  )
}

function PickerField({ id, label, picker }: { id: string; label: string; picker: NonNullable<Picker> }) {
  return (
    <label className='grid gap-1.5 text-xs text-muted-foreground' htmlFor={id}>
      {label}
      <Select value={picker.value} onValueChange={picker.onChange}>
        <SelectTrigger id={id} className='min-w-48'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {picker.options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  )
}

type Row = MyTeamVm['starters']['rows'][number]
type SlotVm = Row['slots'][number]

const rowWidth = { full: 'sm:col-span-2', half: '' }
const rowColumns = { 1: '', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3' }

/** One position's slots side by side, under a heading with how it scores. */
function PositionRow({ row }: { row: Row }) {
  return (
    <div className={cn('grid gap-1.5', rowWidth[row.width])}>
      <div className='flex flex-wrap items-center justify-between gap-x-3 text-xs text-muted-foreground'>
        <span className='font-medium text-foreground'>
          <PosBadge pos={row.key} />
          {row.title}
        </span>
        <span>{row.rule}</span>
      </div>
      <div className={cn('grid gap-3', rowColumns[row.columns])}>
        {row.slots.map((slot) => (
          <PlayerSelect key={slot.key} slot={slot} />
        ))}
      </div>
    </div>
  )
}

function PosBadge({ pos }: { pos: string }) {
  return <span className='me-1.5 inline-block w-7 rounded border text-center font-semibold text-foreground'>{pos}</span>
}

function PlayerSelect({ slot }: { slot: SlotVm }) {
  return (
    <Select value={slot.value} onValueChange={slot.onChange}>
      <SelectTrigger id={slot.id} aria-label={slot.label} className='w-full'>
        <SelectValue placeholder='Pick a player' />
      </SelectTrigger>
      <SelectContent>
        {slot.options.map((o) => (
          <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
            {o.player} <span className='text-muted-foreground'>{o.club}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
