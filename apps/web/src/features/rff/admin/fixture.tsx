import { PageShell } from '../components/page-shell'
import { ByesBar, DrawList, FinalsCard, LockoutBar, RegularSeasonCard } from './components/fixture-cards'
import { useFixtureAdmin } from './use-fixture-admin'

export function AdminFixturePage() {
  const vm = useFixtureAdmin()
  if (!vm.ready) return <PageShell title='Fixture' loading={vm.isLoading} error={vm.error} />
  return (
    <PageShell title='Fixture' description={vm.description}>
      <div className='grid gap-4 lg:grid-cols-2'>
        <RegularSeasonCard regular={vm.regular} />
        <FinalsCard finals={vm.finals} />
      </div>
      {vm.draw.length > 0 && <ByesBar byes={vm.byes} />}
      {vm.draw.length > 0 && <LockoutBar lockouts={vm.lockouts} />}
      {vm.finals.weeks.length > 0 && <DrawList title='Finals' weeks={vm.finals.weeks} />}
      {vm.draw.length > 0 && <DrawList title='Draw' weeks={vm.draw} />}
    </PageShell>
  )
}
