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

export function AddCoachDialog({ dialog }: { dialog: CoachesAdminVm['addDialog'] }) {
  return (
    <Dialog open={dialog.open} onOpenChange={dialog.close}>
      {dialog.open && <AddForm dialog={dialog} />}
    </Dialog>
  )
}

function AddForm({ dialog }: { dialog: CoachesAdminVm['addDialog'] }) {
  const name = useTextField((v) => (dialog.taken(v) ? 'Already in this season.' : null))
  return (
    <DialogContent className='sm:max-w-md'>
      <DialogHeader>
        <DialogTitle>Add a coach to {dialog.year}</DialogTitle>
        <DialogDescription>A returning member keeps their history. Use the name the league knows them by.</DialogDescription>
      </DialogHeader>
      <div className='grid gap-1.5'>
        <Label htmlFor='coach-name'>Name</Label>
        <Input id='coach-name' value={name.value} onChange={(e) => name.setValue(e.target.value)} />
        {name.error && <p className='text-xs text-destructive'>{name.error}</p>}
      </div>
      <DialogFooter>
        <Button variant='outline' onClick={dialog.close}>
          Cancel
        </Button>
        <Button disabled={!name.valid} loading={dialog.saving} onClick={() => dialog.save(name.value)}>
          Add coach
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
