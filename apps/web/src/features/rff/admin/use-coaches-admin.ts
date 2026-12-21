import { useState } from 'react'
import { toast } from 'sonner'
import type { Visit } from '@/lib/league/gateway'
import { useLeagueCommand, useSeason, useVisits } from '@/lib/league/hooks'
import { useNow } from '@/lib/league/use-now'
import type { CoachPatch } from '@/lib/rff/season-commands'
import type { Coach } from '@/lib/rff/types'
import { whenLabel } from '../format'

/** Fisher–Yates; injectable so tests can fix the order. */
export function shuffle<T>(items: T[], random = Math.random): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const report = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Something went wrong.')

/** "Last seen today, 2:10 pm · 14 visits". */
const seenLabel = (v: Visit, now: Date) => `Last seen ${whenLabel(v.lastSeen, now)} · ${v.visits} visit${v.visits === 1 ? '' : 's'}`

/** Coaches admin: the season's coaches, sign-in links, paid/admin flags and draft order. */
export function useCoachesAdmin({ random = Math.random }: { random?: () => number } = {}) {
  const query = useSeason()
  const visits = useVisits(query.data?.season)
  const now = useNow()
  const [linking, setLinking] = useState<Coach | null>(null)
  const [adding, setAdding] = useState(false)
  const patch = useLeagueCommand((g, a: { year: number; id: string; patch: CoachPatch }) => g.updateCoach(a.year, a.id, a.patch))
  const order = useLeagueCommand((g, a: { year: number; ids: string[] }) => g.setDraftOrder(a.year, a.ids))
  const add = useLeagueCommand((g, a: { year: number; name: string }) => g.addCoach(a.year, a.name))
  const season = query.data
  if (!season) return { ready: false as const, isLoading: query.isLoading, error: query.error }

  const year = season.season
  const coaches = [...season.coaches].sort((a, b) => a.draftPosition - b.draftPosition)
  const inSetup = season.status === 'setup'
  const update = (id: string, p: CoachPatch) => patch.mutateAsync({ year, id, patch: p }).catch(report)
  // Nothing until the visits arrive, so nobody is wrongly "not seen yet".
  const seen = (c: Coach) => {
    if (!visits.data) return null
    const visit = visits.data.coaches.find((v) => v.coachId === c.id)
    return visit ? seenLabel(visit, now) : c.email ? 'Not seen yet' : null
  }
  const saveOrder = (ids: string[]) => order.mutateAsync({ year, ids }).catch(report)
  const swap = (i: number, j: number) => {
    const ids = coaches.map((c) => c.id)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    return saveOrder(ids)
  }

  return {
    ready: true as const,
    description: `${coaches.length} coaches in ${year}. Coaches belong to a season; their history follows them.`,
    lockedHint: inSetup ? undefined : 'Only before the draft',
    inSetup,
    setupNote: `Add or remove coaches and draw the draft order while ${year} is in setup. Once the draft opens the line-up is fixed.`,
    removeLabel: `Remove from ${year}`,
    rows: coaches.map((c, i) => ({
      coach: c,
      seen: seen(c),
      owed: c.owed ? `$${c.owed}` : null,
      togglePaid: (v: boolean) => update(c.id, { paid: v }),
      toggleAdmin: (v: boolean) => update(c.id, { isAdmin: v }),
      link: () => setLinking(c),
      linkLabel: c.email ? 'Change sign-in' : 'Link sign-in',
      canMoveUp: inSetup && i > 0,
      canMoveDown: inSetup && i < coaches.length - 1,
      moveUp: () => swap(i, i - 1),
      moveDown: () => swap(i, i + 1),
    })),
    /** Sign-ins that aren't linked to a coach: perhaps a coach using another email. */
    unlinked: (visits.data?.unlinked ?? []).map((v) => ({ email: v.email, seen: seenLabel(v, now) })),
    drawOrder: async () => {
      await saveOrder(shuffle(coaches.map((c) => c.id), random))
      toast.success('Draft order drawn.')
    },
    linkDialog: {
      coach: linking,
      close: () => setLinking(null),
      save: async (email: string) => {
        if (linking) await update(linking.id, { email })
        void visits.refresh()
        setLinking(null)
      },
    },
    addDialog: {
      open: adding,
      openDialog: () => setAdding(true),
      close: () => setAdding(false),
      year,
      taken: (name: string) => coaches.some((c) => c.name.toLowerCase() === name.trim().toLowerCase()),
      save: async (name: string) => {
        await add.mutateAsync({ year, name }).catch(report)
        setAdding(false)
      },
    },
  }
}

export type CoachesAdminVm = Extract<ReturnType<typeof useCoachesAdmin>, { ready: true }>

/** Small form state for the two coach dialogs. */
export function useTextField(validate: (v: string) => string | null) {
  const [value, setValue] = useState('')
  const error = value ? validate(value) : null
  return { value, setValue, error, valid: value.trim().length > 0 && !error, reset: () => setValue('') }
}

export const emailError = (v: string) => (/^\S+@\S+\.\S+$/.test(v) ? null : 'Enter an email address.')
