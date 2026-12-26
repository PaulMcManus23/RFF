import { ConfirmDialog } from '@/components/confirm-dialog'
import { LoadingNotice } from '@/components/loading-notice'
import { Button } from '@/components/ui/button'
import { AuthLayout } from '../auth-layout'
import { useClaim } from './use-claim'

type Props = { email: string; onClaimed: () => void }

export function ClaimPage(props: Props) {
  const vm = useClaim(props)
  if (!vm.ready && !vm.error) return <LoadingNotice title='Finding coaches…' message='Looking for names nobody has claimed.' />
  return (
    <AuthLayout>
      <h1 className='text-2xl font-bold tracking-tight'>Which coach are you?</h1>
      <p className='mt-1 mb-6 text-sm text-muted-foreground'>
        You're signed in as <span className='font-medium break-all text-foreground'>{vm.email}</span>, which isn't linked
        to a coach yet.
      </p>
      {vm.ready ? <Names vm={vm} /> : <Failed vm={vm} />}
      <div className='mt-6 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground'>
        Wrong account?
        <Button variant='link' className='h-auto p-0' onClick={vm.signOut}>
          Sign out
        </Button>
      </div>
    </AuthLayout>
  )
}

type Vm = ReturnType<typeof useClaim>

function Failed({ vm }: { vm: Extract<Vm, { ready: false }> }) {
  return (
    <div role='alert' className='grid justify-items-start gap-3 text-sm'>
      <p>{vm.error}</p>
      <Button variant='outline' loading={vm.retrying} onClick={vm.retry}>
        Try again
      </Button>
    </div>
  )
}

function Names({ vm }: { vm: Extract<Vm, { ready: true }> }) {
  if (vm.coaches.length === 0)
    return <p className='rounded-md border p-3 text-sm'>There are no names left to claim. Ask an admin to add you, or to link this email to you.</p>
  return (
    <>
      <p className='mb-3 text-sm font-medium'>Pick your name to get in:</p>
      <ul className='grid grid-cols-2 gap-2'>
        {vm.coaches.map((c) => (
          <li key={c.key}>
            <Button variant='outline' className='h-auto min-h-11 w-full whitespace-normal' onClick={c.pick}>
              {c.name}
            </Button>
          </li>
        ))}
      </ul>
      <p className='mt-4 text-sm text-muted-foreground'>
        Not here? Your name may already be linked to another email, or you're an admin. Ask an admin to link this one.
      </p>
      <ConfirmDialog
        open={vm.confirm.open}
        onOpenChange={vm.confirm.close}
        title={vm.confirm.title}
        desc={vm.confirm.description}
        confirmText={vm.confirm.confirmText}
        isLoading={vm.confirm.saving}
        handleConfirm={vm.confirm.save}
      />
    </>
  )
}
