import { Navigate } from '@tanstack/react-router'
import { LoadingNotice } from '../components/loading-notice'
import { PageShell } from '../components/page-shell'
import { useHomePage } from './use-home-page'

/** Where the app opens: goes straight on to the page for where the season is up to. */
export function HomePage() {
  const vm = useHomePage()
  if (vm.ready) return <Navigate to={vm.to} replace />
  return (
    <PageShell title='RFF' error={vm.error}>
      <LoadingNotice {...vm.opening} />
    </PageShell>
  )
}
