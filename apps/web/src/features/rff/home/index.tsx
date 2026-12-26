import { Navigate } from '@tanstack/react-router'
import { AuthenticatedLayout } from '@/components/layout/authenticated-layout'
import { LoadingNotice } from '@/components/loading-notice'
import { PageShell } from '../components/page-shell'
import { useHomePage } from './use-home-page'

/**
 * Where the app opens: goes straight on to the page for where the season is up to. The spinner has
 * the window to itself, and stays until that page is there. An error gets the menu back.
 */
export function HomePage() {
  const vm = useHomePage()
  if (vm.error)
    return (
      <AuthenticatedLayout>
        <PageShell title='RFF' error={vm.error} />
      </AuthenticatedLayout>
    )
  return (
    <>
      {vm.ready && <Navigate to={vm.to} replace />}
      <LoadingNotice {...vm.opening} />
    </>
  )
}
