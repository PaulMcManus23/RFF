import { LoadingNotice } from '@/components/loading-notice'

/** Fills the window while the app finds out who's signed in: there's no menu or page until it knows. */
export function CheckingSignIn() {
  return (
    <main className='grid min-h-svh place-items-center p-6'>
      <LoadingNotice title='Opening RFF…' message='Checking your sign-in.' />
    </main>
  )
}
