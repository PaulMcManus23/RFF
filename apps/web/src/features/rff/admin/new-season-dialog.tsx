import { Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Season } from '@/lib/rff/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { CoachAvatar } from '../components/coach-avatar'
import { useNewSeason } from './use-new-season'

type Props = { season: Season; open: boolean; onOpenChange: (open: boolean) => void }

export function NewSeasonDialog({ season, open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <Wizard season={season} onClose={() => onOpenChange(false)} />}
    </Dialog>
  )
}

function Wizard({ season, onClose }: { season: Season; onClose: () => void }) {
  const vm = useNewSeason(season, onClose)
  return (
    <DialogContent className='sm:max-w-lg'>
      <DialogHeader>
        <DialogTitle>{vm.title}</DialogTitle>
        <DialogDescription>{vm.intro}</DialogDescription>
      </DialogHeader>

      <ol className='flex gap-2 text-xs'>
        {vm.steps.map((s) => (
          <li
            key={s.label}
            className={cn('flex-1 border-t-2 pt-2 font-medium', s.done ? 'border-primary' : 'border-muted text-muted-foreground')}
          >
            {s.label}
          </li>
        ))}
      </ol>

      <div className='min-h-64'>
        {vm.step === 0 && <CoachesStep coaches={vm.coaches} />}
        {vm.step === 1 && <RulesStep rules={vm.rules} />}
        {vm.step === 2 && <ListsStep lists={vm.lists} />}
      </div>

      <DialogFooter>
        {vm.canGoBack && (
          <Button variant='outline' onClick={vm.back}>
            Back
          </Button>
        )}
        {vm.isLast ? (
          <Button onClick={vm.create} loading={vm.creating}>
            {vm.createLabel}
          </Button>
        ) : (
          <Button onClick={vm.next} disabled={!vm.canGoNext}>
            Next
          </Button>
        )}
      </DialogFooter>
    </DialogContent>
  )
}

type Vm = ReturnType<typeof useNewSeason>

function CoachesStep({ coaches }: { coaches: Vm['coaches'] }) {
  return (
    <div className='grid gap-3'>
      <p className='text-sm text-muted-foreground'>{coaches.prompt}</p>
      <div className='grid grid-cols-2 gap-2'>
        {coaches.returning.map(({ coach, checked, toggle }) => (
          <label key={coach.id} className='flex items-center gap-2 rounded-md border p-2 text-sm'>
            <Checkbox checked={checked} onCheckedChange={toggle} />
            <CoachAvatar name={coach.name} draftPosition={coach.draftPosition} size='sm' />
            {coach.name}
          </label>
        ))}
        {coaches.added.map((c) => (
          <div key={c.name} className='flex items-center gap-2 rounded-md border border-dashed p-2 text-sm'>
            <Badge variant='secondary'>New</Badge>
            <span className='flex-1'>{c.name}</span>
            <Button variant='ghost' size='icon' className='size-6' onClick={c.remove} aria-label={`Remove ${c.name}`}>
              <X />
            </Button>
          </div>
        ))}
      </div>
      {coaches.former.length > 0 && (
        <div className='grid gap-2'>
          <p className='text-sm font-medium'>{coaches.formerLabel}</p>
          <div className='grid grid-cols-2 gap-2'>
            {coaches.former.map((p) => (
              <label key={p.personId} className='flex items-center gap-2 rounded-md border p-2 text-sm'>
                <Checkbox checked={p.checked} onCheckedChange={p.toggle} />
                <span className='flex-1'>
                  {p.name} <span className='block text-xs text-muted-foreground'>{p.detail}</span>
                </span>
              </label>
            ))}
          </div>
        </div>
      )}
      <div className='flex gap-2'>
        <Input value={coaches.name} onChange={(e) => coaches.setName(e.target.value)} placeholder='New coach name' aria-label='New coach name' />
        <Button variant='outline' onClick={coaches.add} disabled={!coaches.canAdd}>
          <Plus /> Add
        </Button>
      </div>
      {coaches.nameError && <p className='text-xs text-destructive'>{coaches.nameError}</p>}
      <p className='text-xs text-muted-foreground'>{coaches.count}</p>
    </div>
  )
}

function RulesStep({ rules }: { rules: Vm['rules'] }) {
  return (
    <div className='grid gap-3'>
      <label className='flex items-start gap-3 rounded-md border p-3 text-sm'>
        <Checkbox checked={rules.copy} onCheckedChange={rules.setCopy} className='mt-0.5' />
        <span>
          <span className='font-medium'>{rules.copyLabel}</span>
          <span className='block text-muted-foreground'>{rules.copyDetail}</span>
        </span>
      </label>
      <div className='rounded-md bg-muted p-3 text-sm'>{rules.pool}</div>
    </div>
  )
}

function ListsStep({ lists }: { lists: Vm['lists'] }) {
  return (
    <RadioGroup value={lists.value} onValueChange={lists.set} className='grid gap-2'>
      {lists.options.map((o) => (
        <Label
          key={o.value}
          htmlFor={`lists-${o.value}`}
          className='flex items-start gap-3 rounded-md border p-3 font-normal has-[[data-state=checked]]:border-primary'
        >
          <RadioGroupItem id={`lists-${o.value}`} value={o.value} className='mt-0.5' />
          <span>
            <span className='font-medium'>{o.title}</span>
            <span className='block text-sm text-muted-foreground'>{o.detail}</span>
          </span>
        </Label>
      ))}
    </RadioGroup>
  )
}
