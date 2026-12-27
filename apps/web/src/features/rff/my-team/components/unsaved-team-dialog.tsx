import { Save } from 'lucide-react'
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import type { MyTeamVm } from '../use-my-team'

/** Before leaving a team with unsaved picks: save them, drop them or stay. */
export function UnsavedTeamDialog({ unsaved }: { unsaved: MyTeamVm['unsaved'] }) {
  return (
    <AlertDialog open={unsaved.open}>
      <AlertDialogContent onEscapeKeyDown={unsaved.stay}>
        <AlertDialogHeader className='text-start'>
          <AlertDialogTitle>{unsaved.title}</AlertDialogTitle>
          <AlertDialogDescription>{unsaved.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant='outline' disabled={unsaved.saving} onClick={unsaved.stay}>
            Keep editing
          </Button>
          <Button variant='outline' disabled={unsaved.saving} onClick={unsaved.discard}>
            Don&rsquo;t save
          </Button>
          {unsaved.canSave && (
            <Button onClick={unsaved.save} loading={unsaved.saving}>
              <Save /> Save and go
            </Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
