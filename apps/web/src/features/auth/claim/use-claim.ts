import { useState } from 'react'
import { toast } from 'sonner'
import { authProvider } from '@/lib/auth'
import { useLeagueCommand, useUnclaimed } from '@/lib/league/hooks'
import type { UnclaimedCoach } from '@/lib/rff/coach-claims'

type Options = {
  /** Who they're signed in as. */
  email: string
  /** Opens the league, now that they're in it. */
  onClaimed: () => void
}

/** Someone who has signed in but isn't linked to a coach says which one they are, which lets them in. */
export function useClaim({ email, onClaimed }: Options) {
  const unclaimed = useUnclaimed()
  const [picked, setPicked] = useState<UnclaimedCoach | null>(null)
  const claim = useLeagueCommand((g, c: UnclaimedCoach) => g.claimCoach(c.year, c.coachId))
  const signOut = () => void authProvider.signOut()
  if (!unclaimed.data)
    return {
      ready: false as const,
      email,
      error: unclaimed.error?.message ?? null,
      retry: () => void unclaimed.refetch(),
      retrying: unclaimed.isFetching,
      signOut,
    }

  // Someone else may claim the coach while they're being asked: then there's nothing left to confirm.
  const asking = unclaimed.data.find((c) => c.coachId === picked?.coachId && c.year === picked.year)
  return {
    ready: true as const,
    email,
    signOut,
    coaches: unclaimed.data.map((c) => ({ key: `${c.year}|${c.coachId}`, name: c.name, pick: () => setPicked(c) })),
    confirm: {
      open: !!asking,
      close: () => setPicked(null),
      title: asking ? `Are you ${asking.name}?` : '',
      description: asking ? `This links ${email} to ${asking.name}, in every season. If you pick the wrong name, an admin can reset it.` : '',
      confirmText: asking ? `Yes, I'm ${asking.name}` : '',
      saving: claim.isPending,
      save: async () => {
        if (!asking) return
        try {
          await claim.mutateAsync(asking)
        } catch (e) {
          toast.error(e instanceof Error ? e.message : 'Something went wrong.')
          void unclaimed.refetch()
          return
        }
        toast.success(`G'day ${asking.name}. You're in.`)
        onClaimed()
      },
    },
  }
}
