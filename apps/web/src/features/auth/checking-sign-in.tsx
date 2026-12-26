import { LoadingNotice } from '@/components/loading-notice'

/** While the app finds out who's signed in: there's no menu or page until it knows. */
export function CheckingSignIn() {
  return <LoadingNotice title='Opening RFF…' message='Checking your sign-in.' />
}
