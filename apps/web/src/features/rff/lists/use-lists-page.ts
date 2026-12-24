import { useState } from 'react'
import { useSeason } from '@/lib/league/hooks'
import { useSeasonRole } from '@/lib/league/season-scope'
import { profileUrls } from '@/lib/rff/afl-profile'
import { listSummary, type PoolPlayer } from '@/lib/rff/list-rules'

export type ListDialog = { out?: string; incoming?: PoolPlayer } | null

/** Lists page: whose list is being managed and which change dialog is open. */
export function useListsPage() {
  const query = useSeason()
  const role = useSeasonRole()
  const [managed, setManaged] = useState<string | null>(null)
  const [dialog, setDialog] = useState<ListDialog>(null)

  const season = query.data
  if (!season) return { ready: false as const, isLoading: query.isLoading, error: query.error }

  const isAdmin = role.isAdmin
  const ownId = season.coaches.some((c) => c.id === role.coachId) ? role.coachId : null
  // Admins can manage anyone's list; a coach only their own.
  const coachId = (isAdmin && managed) || ownId || (isAdmin ? season.coaches[0]?.id ?? null : null)
  const summary = coachId ? listSummary(season, coachId) : null

  return {
    ready: true as const,
    season,
    profileUrl: profileUrls(season),
    isAdmin,
    coachId,
    coach: season.coaches.find((c) => c.id === coachId) ?? null,
    description: `${season.settings.draftRounds} draft picks each, plus up to ${season.settings.changesAllowed} changes. Delisted players are out for the season.`,
    defaultTab: coachId ? 'mine' : 'all',
    manageTabLabel: coachId !== null && coachId === ownId ? 'My list' : 'Manage list',
    coachChoices: isAdmin ? season.coaches : undefined,
    summary,
    canChange: !!summary && (summary.left > 0 || isAdmin),
    delistedCount: Object.values(season.lists).flat().filter((p) => p.delisted).length,
    selectCoach: setManaged,
    dialog,
    openDelist: (pick: string) => setDialog({ out: pick }),
    openPickUp: (incoming: PoolPlayer) => setDialog({ incoming }),
    closeDialog: () => setDialog(null),
  }
}
