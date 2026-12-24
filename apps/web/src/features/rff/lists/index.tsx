import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageShell } from '../components/page-shell'
import { AllListsGrid } from './components/all-lists-grid'
import { AvailablePlayersCard } from './components/available-players-card'
import { ChangesCard } from './components/changes-card'
import { ListChangeDialog } from './components/list-change-dialog'
import { ManageListCard } from './components/manage-list-card'
import { useListsPage } from './use-lists-page'

export function ListsPage() {
  const vm = useListsPage()
  if (!vm.ready) return <PageShell title='Lists' loading={vm.isLoading} error={vm.error} />
  return (
    <PageShell title='Lists' description={vm.description}>
      <Tabs defaultValue={vm.defaultTab}>
        <TabsList>
          {vm.coach && <TabsTrigger value='mine'>{vm.manageTabLabel}</TabsTrigger>}
          <TabsTrigger value='all'>All lists</TabsTrigger>
          <TabsTrigger value='available'>Available</TabsTrigger>
        </TabsList>

        {vm.coach && vm.summary && (
          <TabsContent value='mine' className='mt-4'>
            <div className='grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]'>
              <ManageListCard
                season={vm.season}
                coach={vm.coach}
                summary={vm.summary}
                canChange={vm.canChange}
                profileUrl={vm.profileUrl}
                coaches={vm.coachChoices}
                onCoachChange={vm.selectCoach}
                onDelist={vm.openDelist}
              />
              <ChangesCard changes={vm.summary.changes} allowed={vm.summary.allowed} profileUrl={vm.profileUrl} />
            </div>
          </TabsContent>
        )}

        <TabsContent value='all' className='mt-4'>
          <AllListsGrid season={vm.season} />
        </TabsContent>

        <TabsContent value='available' className='mt-4'>
          <AvailablePlayersCard season={vm.season} delistedCount={vm.delistedCount} onPickUp={vm.coach ? vm.openPickUp : undefined} />
        </TabsContent>
      </Tabs>

      {vm.coach && (
        <ListChangeDialog
          season={vm.season}
          coachId={vm.coach.id}
          out={vm.dialog?.out}
          incoming={vm.dialog?.incoming}
          isAdmin={vm.isAdmin}
          open={vm.dialog !== null}
          onClose={vm.closeDialog}
        />
      )}
    </PageShell>
  )
}
