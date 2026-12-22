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
  if (!vm.open) return <PageShell title='My team' description={vm.message} />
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
      <Alert className='mb-4'>
        <Info />
        <AlertDescription>{vm.status}</AlertDescription>
      </Alert>
      <div className='grid gap-4 lg:grid-cols-3'>
        {vm.groups.map((g) => (
          <SlotGroup key={g.title} group={g} />
        ))}
      </div>
      <p className='mt-4 flex items-center gap-1.5 text-xs text-muted-foreground'>
        <Lock className='size-3.5' /> Other coaches can't see your team until the round locks.
      </p>
    </PageShell>
  )
}

function SlotGroup({ group }: { group: MyTeamVm['groups'][number] }) {
  return (
    <Card className={cn(group.wide && 'lg:col-span-2')}>
      <CardHeader>
        <CardTitle>{group.title}</CardTitle>
        <CardDescription>{group.description}</CardDescription>
      </CardHeader>
      <CardContent className={cn('grid gap-3', group.wide && 'sm:grid-cols-2')}>
        {group.slots.map((slot) => (
          <label key={slot.key} className='grid gap-1.5'>
            <span className='flex items-center justify-between text-xs text-muted-foreground'>
              <span>
                <span className='me-1.5 inline-block w-7 rounded border text-center font-semibold text-foreground'>{slot.pos}</span>
                {slot.label}
              </span>
              {slot.rule && <span>{slot.rule}</span>}
            </span>
            <Select value={slot.value} onValueChange={slot.onChange}>
              <SelectTrigger id={slot.id} className='w-full'>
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
          </label>
        ))}
      </CardContent>
    </Card>
  )
}
