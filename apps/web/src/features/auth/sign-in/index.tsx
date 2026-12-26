import { useSearch } from '@tanstack/react-router'
import { authProvider } from '@/lib/auth'
import { useSeason } from '@/lib/league/hooks'
import { Button } from '@/components/ui/button'
import { AuthLayout } from '../auth-layout'
import { UserAuthForm } from './components/user-auth-form'

export function SignIn() {
  const { redirect, expired } = useSearch({ from: '/(auth)/sign-in' })
  const { data } = useSeason()

  return (
    <AuthLayout>
      <h1 className='text-2xl font-bold tracking-tight'>Sign in</h1>
      <p className='mt-1 mb-6 text-sm text-muted-foreground'>
        {expired
          ? 'Your sign-in has expired. Sign in again to carry on where you were.'
          : 'Everything in RFF is for coaches only.'}
        {!expired && !authProvider.usesPinForm && ' First time here? Sign in, then pick your name.'}
      </p>
      {authProvider.usesPinForm ? (
        <UserAuthForm coaches={data?.coaches ?? []} redirectTo={redirect} />
      ) : (
        <div className='grid gap-2'>
          {authProvider.options.map((o) => (
            <Button
              key={o.id}
              variant='outline'
              onClick={() =>
                authProvider.signIn({
                  kind: 'redirect',
                  provider: o.id,
                  returnTo: redirect,
                })
              }
            >
              {o.label}
            </Button>
          ))}
        </div>
      )}
      {import.meta.env.VITE_PREVIEW === '1' && (
        <p className='mt-6 rounded-md border border-dashed p-3 text-xs text-muted-foreground'>
          Preview build: any 4-digit PIN works.
        </p>
      )}
    </AuthLayout>
  )
}
