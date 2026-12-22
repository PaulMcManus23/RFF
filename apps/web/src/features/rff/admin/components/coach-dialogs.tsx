import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { emailError, useTextField, type CoachesAdminVm } from '../use-coaches-admin'

export function LinkSignInDialog({ dialog }: { dialog: CoachesAdminVm['linkDialog'] }) {
  return (
    <Dialog open={!!dialog.coach} onOpenChange={dialog.close}>
      {dialog.coach && <LinkForm name={dialog.coach.name} dialog={dialog} />}
    </Dialog>
  )
}

function LinkForm({ name, dialog }: { name: string; dialog: CoachesAdminVm['linkDialog'] }) {
  const email = useTextField(emailError)
  return (
    <DialogContent className='sm:max-w-md'>
      <DialogHeader>
        <DialogTitle>Link {name}'s sign-in</DialogTitle>
        <DialogDescription>The email of the Microsoft account they sign in with.</DialogDescription>
      </DialogHeader>
      <div className='grid gap-1.5'>
        <Label htmlFor='link-email'>Email</Label>
        <Input id='link-email' type='email' value={email.value} onChange={(e) => email.setValue(e.target.value)} placeholder='name@example.com' />
        {email.error && <p className='text-xs text-destructive'>{email.error}</p>}
      </div>
      <DialogFooter>
        <Button variant='outline' onClick={dialog.close}>
          Cancel
        </Button>
        <Button disabled={!email.valid} loading={dialog.saving} onClick={() => dialog.save(email.value)}>
          Link
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

export function RenameCoachDialog({ dialog }: { dialog: CoachesAdminVm['renameDialog'] }) {
  return (
    <Dialog open={!!dialog.coach} onOpenChange={dialog.close}>
      {dialog.coach && <RenameForm name={dialog.coach.name} dialog={dialog} />}
    </Dialog>
  )
}

function RenameForm({ name, dialog }: { name: string; dialog: CoachesAdminVm['renameDialog'] }) {
  const field = useTextField(dialog.error, name)
  return (
    <DialogContent className='sm:max-w-md'>
      <DialogHeader>
        <DialogTitle>Rename {name}</DialogTitle>
        <DialogDescription>{dialog.description}</DialogDescription>
      </DialogHeader>
      <div className='grid gap-1.5'>
        <Label htmlFor='coach-rename'>Name</Label>
        <Input id='coach-rename' value={field.value} onChange={(e) => field.setValue(e.target.value)} />
        {field.error && <p className='text-xs text-destructive'>{field.error}</p>}
      </div>
      <DialogFooter>
        <Button variant='outline' onClick={dialog.close}>
          Cancel
        </Button>
        <Button disabled={!dialog.canSave(field.value)} loading={dialog.saving} onClick={() => dialog.save(field.value)}>
          Rename
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

export function AddCoachDialog({ dialog }: { dialog: CoachesAdminVm['addDialog'] }) {
  return (
    <Dialog open={dialog.open} onOpenChange={dialog.close}>
      {dialog.open && <AddForm dialog={dialog} />}
    </Dialog>
  )
}

function AddForm({ dialog }: { dialog: CoachesAdminVm['addDialog'] }) {
  const name = useTextField(dialog.nameError)
  return (
    <DialogContent className='sm:max-w-md'>
      <DialogHeader>
        <DialogTitle>Add a coach to {dialog.year}</DialogTitle>
        <DialogDescription>A former coach comes back as themselves, with their history and sign-in. Someone new needs a name nobody in the league has had.</DialogDescription>
      </DialogHeader>
      {dialog.former.length > 0 && (
        <div className='grid gap-1.5'>
          <Label>Former coaches</Label>
          <ul className='grid max-h-48 gap-1 overflow-y-auto'>
            {dialog.former.map((p) => (
              <li key={p.personId} className='flex items-center gap-2 rounded-md border p-2 text-sm'>
                <span className='flex-1'>
                  {p.name} <span className='text-xs text-muted-foreground'>{p.detail}</span>
                </span>
                <Button size='sm' variant='outline' loading={p.adding} disabled={dialog.saving} onClick={p.add}>
                  Add back
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className='grid gap-1.5'>
        <Label htmlFor='coach-name'>New coach</Label>
        <Input id='coach-name' value={name.value} onChange={(e) => name.setValue(e.target.value)} />
        {name.error && <p className='text-xs text-destructive'>{name.error}</p>}
      </div>
      <DialogFooter>
        <Button variant='outline' onClick={dialog.close}>
          Cancel
        </Button>
        <Button disabled={!name.valid || dialog.saving} loading={dialog.addingNew} onClick={() => dialog.save(name.value)}>
          Add coach
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
