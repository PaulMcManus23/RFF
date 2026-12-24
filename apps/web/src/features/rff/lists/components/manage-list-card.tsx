import type { ProfileUrl } from '@/lib/rff/afl-profile'
import type { listSummary } from '@/lib/rff/list-rules'
import type { Coach, Season } from '@/lib/rff/types'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CoachAvatar } from '../../components/coach-avatar'
import { PlayerFormDialog } from '../../form/player-form-dialog'
import { usePlayerForm } from '../../form/use-player-form'
import { ChangesMeter } from './changes-meter'
import { CoachSelect } from './coach-select'
import { ListTable } from './list-table'

type Props = {
  season: Season
  coach: Coach
  summary: ReturnType<typeof listSummary>
  canChange: boolean
  profileUrl: ProfileUrl
  /** Shown to admins so they can manage any coach's list. */
  coaches?: Coach[]
  onCoachChange: (id: string) => void
  onDelist: (pick: string) => void
}

export function ManageListCard({ season, coach, summary, canChange, profileUrl, coaches, onCoachChange, onDelist }: Props) {
  const form = usePlayerForm(season)
  return (
    <Card className='gap-0 pb-0'>
      <CardHeader className='flex flex-row flex-wrap items-center gap-3 border-b pb-4'>
        <CoachAvatar name={coach.name} draftPosition={coach.draftPosition} size='lg' />
        <div className='min-w-0 flex-1'>
          <CardTitle>{coach.name}</CardTitle>
          <CardDescription>
            {summary.active} players · {summary.left} of {summary.allowed} changes left
          </CardDescription>
          {form.note && <CardDescription className='text-xs'>{form.note}</CardDescription>}
        </div>
        {coaches && <CoachSelect coaches={coaches} value={coach.id} onChange={onCoachChange} />}
        <ChangesMeter used={summary.used} allowed={summary.allowed} />
      </CardHeader>
      <CardContent className='px-0'>
        <ListTable entries={summary.entries} canChange={canChange} profileUrl={profileUrl} form={form} onDelist={onDelist} />
      </CardContent>
      <PlayerFormDialog info={form.dialog} />
    </Card>
  )
}
