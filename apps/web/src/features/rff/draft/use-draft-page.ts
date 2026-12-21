import { useState } from 'react'
import { toast } from 'sonner'
import { useLiveStore } from '@/stores/live-store'
import type { LiveStatus } from '@/lib/league/gateway'
import { useLeagueCommand, useSeason } from '@/lib/league/hooks'
import { useSeasonRole } from '@/lib/league/season-scope'
import {
  draftSlot,
  draftState,
  undoablePick,
  draftReset,
  type DraftPick,
  type MakePick,
} from '@/lib/rff/draft'
import type { PoolPlayer } from '@/lib/rff/list-rules'
import type { Coach, Season } from '@/lib/rff/types'

export type BoardCell = {
  key: string
  overall: number
  pick: DraftPick | null
  onClock: boolean
}
export type BoardRow = { round: number; arrow: '→' | '←'; cells: BoardCell[] }

const liveLabels: Record<LiveStatus, string> = {
  connecting: 'Connecting…',
  live: 'Live',
  polling: 'Updating every few seconds',
}

const errorText = (e: unknown, fallback: string) =>
  e instanceof Error ? e.message : fallback

/** Picks until a coach's next turn, counting from the pick on the clock (0: it's theirs now). */
function picksUntil(
  season: Season,
  coachId: string,
  from: number,
  total: number
) {
  for (let overall = from; overall <= total; overall++) {
    if (draftSlot(season, overall).coachId === coachId)
      return { overall, wait: overall - from }
  }
  return null
}

function board(
  season: Season,
  order: Coach[],
  picks: DraftPick[],
  onClock: number | null
): BoardRow[] {
  const byOverall = new Map(picks.map((p) => [p.overall, p]))
  const n = order.length
  return Array.from({ length: season.settings.draftRounds }, (_, i) => {
    const round = i + 1
    return {
      round,
      arrow: round % 2 ? '→' : '←',
      cells: order.map((c, ci) => {
        const overall = (round - 1) * n + (round % 2 ? ci + 1 : n - ci)
        return {
          key: c.id,
          overall,
          pick: byOverall.get(overall) ?? null,
          onClock: overall === onClock,
        }
      }),
    }
  })
}

/** Draft page: the board, whose pick it is, and (for the coach on the clock or an admin) making it. */
export function useDraftPage() {
  // The board must keep up with everyone else's picks: poll if changes can't arrive live.
  const query = useSeason(undefined, { pollWhenNotLive: true })
  const role = useSeasonRole()
  const liveStatus = useLiveStore((s) => s.status)
  const [confirming, setConfirming] = useState<PoolPlayer | null>(null)
  const [undoOpen, setUndoOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const year = query.data?.season ?? 0
  const open = useLeagueCommand((g, _: void) => g.openDraft(year))
  const pick = useLeagueCommand((g, args: MakePick) => g.makePick(year, args))
  const undo = useLeagueCommand((g, _: void) => g.undoPick(year))
  const reset = useLeagueCommand((g, _: void) => g.resetDraft(year))
  const [resetOpen, setResetOpen] = useState(false)

  const season = query.data
  if (!season)
    return {
      ready: false as const,
      isLoading: query.isLoading,
      error: query.error,
    }

  const state = draftState(season)
  const name = (id: string) =>
    season.coaches.find((c) => c.id === id)?.name ?? id
  const isAdmin = role.isAdmin
  const myId = season.coaches.some((c) => c.id === role.coachId)
    ? role.coachId
    : null
  const next = state.next
  const onClockName = next ? name(next.coachId) : null
  const mine = !!next && next.coachId === myId
  const canPick = !!next && (mine || isAdmin)
  const lastPick = undoablePick(season)
  const resettable = draftReset(season)
  const upcoming =
    next && myId && !mine
      ? picksUntil(season, myId, next.overall, state.total)
      : null
  const n = state.order.length

  const description =
    season.status === 'setup'
      ? `Snake order: 1 to ${n}, then ${n} to 1. ${state.rounds} rounds once the draft opens.`
      : next
        ? `Pick ${next.overall} of ${state.total}, round ${next.round}. ${mine ? "You're on the clock." : `${onClockName} is on the clock.`}`
        : `Snake order: 1 to ${n}, then ${n} to 1. ${state.picks.length} picks.`

  const makePick = async () => {
    if (!next || !confirming) return
    setError(null)
    try {
      await pick.mutateAsync({ coachId: next.coachId, player: confirming })
      toast.success(
        `${name(next.coachId)} took ${confirming.player} with pick ${next.overall}.`
      )
      setConfirming(null)
    } catch (e) {
      setError(errorText(e, 'Could not make the pick.'))
    }
  }

  const run = async (
    command: () => Promise<Season>,
    done: string,
    fallback: string
  ) => {
    try {
      await command()
      toast.success(done)
      return true
    } catch (e) {
      toast.error(errorText(e, fallback))
      return false
    }
  }

  return {
    ready: true as const,
    season,
    title: `${season.season} draft`,
    description,
    live: { status: liveStatus, label: liveLabels[liveStatus] },
    order: state.order,
    rows: board(season, state.order, state.picks, next?.overall ?? null),
    progress: { made: state.picks.length, total: state.total },

    /** Shown while the draft is open. */
    clock: next
      ? {
          coachName: onClockName!,
          overall: next.overall,
          round: next.round,
          mine,
          canPick,
          heading: mine
            ? 'Your pick'
            : canPick
              ? `Picking for ${onClockName}`
              : `Waiting for ${onClockName}`,
          note: upcoming
            ? upcoming.wait === 1
              ? `You pick next, at #${upcoming.overall}.`
              : `Your next pick is #${upcoming.overall}, in ${upcoming.wait} picks.`
            : null,
        }
      : null,

    canOpen: isAdmin && season.status === 'setup',
    openDraft: () =>
      run(
        () => open.mutateAsync(),
        'The draft is open.',
        'Could not open the draft.'
      ),
    opening: open.isPending,

    undo:
      isAdmin && lastPick
        ? {
            label: `Undo pick ${lastPick.overall}`,
            description: `${name(lastPick.coachId)}'s pick of ${lastPick.player} (${lastPick.club}) is taken back, and ${lastPick.player} goes back in the pool.`,
            open: undoOpen,
            setOpen: setUndoOpen,
            confirm: async () => {
              if (
                await run(
                  () => undo.mutateAsync(),
                  `Pick ${lastPick.overall} undone.`,
                  'Could not undo the pick.'
                )
              )
                setUndoOpen(false)
            },
            busy: undo.isPending,
          }
        : null,

    reset:
      isAdmin && resettable.ok
        ? {
            label: 'Reset draft',
            description:
              (resettable.picks
                ? `Every pick is cleared (${resettable.picks})` +
                  (resettable.changes ? `, with ${resettable.changes} list change${resettable.changes === 1 ? '' : 's'}` : '') +
                  (resettable.teams ? ` and ${resettable.teams} named team${resettable.teams === 1 ? '' : 's'}` : '') +
                  `, and ${season.season} goes back to setting up.`
                : `No picks have been made. The draft closes and ${season.season} goes back to setting up.`) +
              " The coaches, draft order, AFL lists and fixture stay. This can't be undone.",
            open: resetOpen,
            setOpen: setResetOpen,
            confirm: async () => {
              if (await run(() => reset.mutateAsync(), 'The draft has been reset.', 'Could not reset the draft.')) setResetOpen(false)
            },
            busy: reset.isPending,
          }
        : null,

    /** The pick being confirmed. */
    confirm: {
      player: confirming,
      title: confirming && next ? `Draft ${confirming.player}?` : '',
      description:
        confirming && next
          ? `${confirming.player} (${confirming.club}) goes to ${onClockName} with pick ${next.overall}, round ${next.round}.`
          : '',
      error,
      busy: pick.isPending,
      choose: (p: PoolPlayer) => {
        setError(null)
        setConfirming(p)
      },
      cancel: () => setConfirming(null),
      submit: makePick,
    },
  }
}
