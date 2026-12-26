import { Navigate } from '@tanstack/react-router'
import { PageShell } from '../components/page-shell'
import { useHomePage } from './use-home-page'

/** Where the app opens: goes straight on to the page for where the season is up to. */
export function HomePage() {
  const vm = useHomePage()
  if (!vm.ready) return <PageShell title='RFF' loading={vm.isLoading} error={vm.error} />
  return <Navigate to={vm.to} replace />
}
