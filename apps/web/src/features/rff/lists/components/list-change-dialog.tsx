import { ArrowDown, Check, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { PoolPlayer } from '@/lib/rff/list-rules'
import type { Season } from '@/lib/rff/types'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useListChange } from '../use-list-change'

type Props = {
  season: Season
  coachId: string
  out?: string
  incoming?: PoolPlayer
  isAdmin: boolean
  open: boolean
  onClose: () => void
}

export function ListChangeDialog({ open, onClose, ...rest }: Props) {
  return (
    <Dialog open={open} onOpenChange={onClose}>
      {open && <ListChangeForm {...rest} onDone={onClose} />}
    </Dialog>
  )
}

function ListChangeForm(props: Omit<Props, 'open' | 'onClose'> & { onDone: () => void }) {
  const vm = useListChange(props)
  return (
    <DialogContent className='sm:max-w-lg'>
      <DialogHeader>
        <DialogTitle>Delist and replace</DialogTitle>
        <DialogDescription>{vm.summary}</DialogDescription>
      </DialogHeader>

      <div className='grid gap-4'>
        <div className='grid gap-2'>
          <Label htmlFor='change-out'>Delist</Label>
          <Select value={vm.outPick} onValueChange={vm.setOutPick} disabled={vm.outFixed}>
            <SelectTrigger id='change-out' className='w-full'>
              <SelectValue placeholder='Choose a player on the list' />
            </SelectTrigger>
            <SelectContent>
              {vm.outOptions.map((p) => (
                <SelectItem key={p.pick} value={p.pick}>
                  {p.player} <span className='text-muted-foreground'>{p.club}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <ArrowDown className='mx-auto size-4 text-muted-foreground' aria-hidden />

        <div className='grid gap-2'>
          <Label>Replace with</Label>
          {vm.incomingFixed ? (
            <div className='flex items-center justify-between rounded-md border px-3 py-2 text-sm'>
              <span className='font-medium'>{vm.incomingFixed.player}</span>
              <Badge variant='outline'>{vm.incomingFixed.club}</Badge>
            </div>
          ) : (
            <Command className='rounded-md border'>
              <CommandInput placeholder={vm.poolPlaceholder} />
              <CommandList className='max-h-56'>
                <CommandEmpty>No available player matches.</CommandEmpty>
                {vm.pool.map((p) => (
                  <CommandItem key={p.key} value={p.search} onSelect={() => vm.setInKey(p.key)}>
                    <Check className={cn('size-4', p.key === vm.inKey ? 'opacity-100' : 'opacity-0')} />
                    <span className='flex-1'>{p.player}</span>
                    <span className='text-xs text-muted-foreground'>{p.club}</span>
                  </CommandItem>
                ))}
              </CommandList>
            </Command>
          )}
        </div>

        <div className='grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center'>
          <Label htmlFor='change-round'>Counts from</Label>
          <Select value={vm.fromRound} onValueChange={vm.setFromRound}>
            <SelectTrigger id='change-round' className='w-full sm:w-40'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {vm.rounds.map((r) => (
                <SelectItem key={r.value} value={r.value}>
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {vm.limitHit && (
          <Alert variant={vm.canOverride ? 'default' : 'destructive'}>
            <TriangleAlert />
            <AlertTitle>No changes left</AlertTitle>
            <AlertDescription>
              {vm.canOverride ? (
                <label className='flex items-center gap-2'>
                  <Checkbox checked={vm.override} onCheckedChange={vm.setOverride} />
                  Override the limit as an admin ruling. It goes in the activity log.
                </label>
              ) : (
                vm.limitMessage
              )}
            </AlertDescription>
          </Alert>
        )}

        {vm.error && <p className='text-sm text-destructive'>{vm.error}</p>}
      </div>

      <DialogFooter>
        <Button variant='outline' onClick={props.onDone}>
          Cancel
        </Button>
        <Button onClick={vm.submit} disabled={!vm.canSubmit} loading={vm.submitting}>
          {vm.submitLabel}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
