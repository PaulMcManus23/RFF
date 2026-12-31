import { useState } from 'react'
import { toast } from 'sonner'
import { useLiveStore } from '@/stores/live-store'
import { useLeagueCommand, useSeason } from '@/lib/league/hooks'
import { useSeasonRole } from '@/lib/league/season-scope'
import {
  draftSlot,
  draftState,
  overallPick,
  undoablePick,
  draftReset,
  type DraftPick,
  type DraftSlot,
  type MakePick,
} from '@/lib/rff/draft'
import type { PoolPlayer } from '@/lib/rff/list-rules'
import type { Season } from '@/lib/rff/types'
import { useFullScreen } from '@/hooks/use-full-screen'
import { listOf } from '../format'
import { board, liveLabels } from './board'
import { usePersonalView } from './use-personal-view'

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

/** How many of a coach's picks to name before the draft opens. */
const FIRST_PICKS = 3

/** Before the draft opens: which picks a coach has, once an admin has set the order. */
function picksToCome(season: Season, coachId: string | null) {
  if (!season.draftOrderSet) return "The draft order isn't set yet."
  if (!coachId) return null
  const rounds = Math.min(FIRST_PICKS, season.settings.draftRounds)
  const [first, ...then] = Array.from({ length: rounds }, (_, i) => overallPick(season, coachId, i + 1))
  return `You have pick ${first}${then.length ? `, then ${listOf(then.map(String))}` : ''}.`
}

/** Draft page: the board, whose pick it is, and (for the coach on the clock or an admin) making it. */
export function useDraftPage() {
  // The board must keep up with everyone else's picks: poll if changes can't arrive live.
  const query = useSeason(undefined, { pollWhenNotLive: true })
  const role = useSeasonRole()
  const liveStatus = useLiveStore((s) => s.status)
  /** The player being confirmed, and the pick it's for: it stays that pick if the draft moves on. */
  const [confirming, setConfirming] = useState<{ player: PoolPlayer; slot: DraftSlot } | null>(null)
  /** The pick the undo dialog was opened for: it stays that pick if the draft moves on. */
  const [undoing, setUndoing] = useState<DraftPick | null>(null)
  const [error, setError] = useState<string | null>(null)

  const year = query.data?.season ?? 0
  const open = useLeagueCommand((g, _: void) => g.openDraft(year))
  const pick = useLeagueCommand((g, args: MakePick) => g.makePick(year, args))
  const undo = useLeagueCommand((g, pick: DraftPick) => g.undoPick(year, pick))
  const reset = useLeagueCommand((g, _: void) => g.resetDraft(year))
  const [resetOpen, setResetOpen] = useState(false)
  const fullScreen = useFullScreen()
  const personal = usePersonalView(query.data, role.coachId)

  const season = query.data
  if (!season)
    return {
      ready: false as const,
      isLoading: query.isLoading,
      error: query.error,
    }

  const state = draftState(season)
  const planning = season.status === 'setup'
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
  const lastPick = undoing ?? undoablePick(season)
  const resettable = draftReset(season)
  const upcoming =
    next && myId && !mine
      ? picksUntil(season, myId, next.overall, state.total)
      : null
  const n = state.order.length

  const description =
    planning
      ? [
          picksToCome(season, myId),
          `Snake order: 1 to ${n}, then ${n} to 1. ${state.rounds} rounds once the draft opens.`,
        ]
          .filter(Boolean)
          .join(' ')
      : next
        ? `Pick ${next.overall} of ${state.total}, round ${next.round}. ${mine ? "You're on the clock." : `${onClockName} is on the clock.`}`
        : `Snake order: 1 to ${n}, then ${n} to 1. ${state.picks.length} picks.`

  const makePick = async () => {
    if (!confirming) return
    const { player, slot } = confirming
    setError(null)
    try {
      await pick.mutateAsync({ coachId: slot.coachId, player, overall: slot.overall })
      toast.success(
        `${name(slot.coachId)} took ${player.player} with pick ${slot.overall}.`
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
    fullScreen,
    live: { status: liveStatus, label: liveLabels[liveStatus] },
    /** The picks, once the draft opens. */
    board: planning
      ? null
      : {
          order: state.order,
          rows: board(season, state.order, state.picks, next?.overall ?? null).map(
            (row) => ({
              ...row,
              cells: row.cells.map((c) => ({
                ...c,
                tags:
                  c.pick && c.key === myId
                    ? personal?.tagLabel(c.pick)
                    : undefined,
              })),
            })
          ),
        },
    progress: { made: state.picks.length, total: state.total },

    /** The signed-in coach's own planning, or null when they don't coach this season. */
    personal,
    /** Whether the wish list can draft straight away: only for the coach's own pick. */
    canPickWish: mine,

    /** Before the draft opens, in place of the board: the pool to build a wish list from. */
    planning: planning
      ? {
          players: {
            heading: 'AFL players',
            note: personal
              ? 'Star players for your wish list.'
              : "The draft hasn't opened yet.",
          },
        }
      : null,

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
          note:
            `Pick ${next.overall}, round ${next.round}.` +
            (!upcoming
              ? ''
              : upcoming.wait === 1
                ? ` You pick next, at #${upcoming.overall}.`
                : ` Your next pick is #${upcoming.overall}, in ${upcoming.wait} picks.`),
        }
      : null,

    /** There's nothing to watch until the draft opens. */
    canSpectate: !planning,

    canOpen: isAdmin && planning,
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
            open: undoing !== null,
            setOpen: (open: boolean) => setUndoing(open ? lastPick : null),
            confirm: async () => {
              if (
                await run(
                  () => undo.mutateAsync(lastPick),
                  `Pick ${lastPick.overall} undone.`,
                  'Could not undo the pick.'
                )
              )
                setUndoing(null)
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
                  (resettable.changes
                    ? `, with ${resettable.changes} list change${resettable.changes === 1 ? '' : 's'}`
                    : '') +
                  (resettable.teams
                    ? ` and ${resettable.teams} named team${resettable.teams === 1 ? '' : 's'}`
                    : '') +
                  `, and ${season.season} goes back to setting up.`
                : `No picks have been made. The draft closes and ${season.season} goes back to setting up.`) +
              " The coaches, draft order, AFL lists and fixture stay. This can't be undone.",
            open: resetOpen,
            setOpen: setResetOpen,
            confirm: async () => {
              if (
                await run(
                  () => reset.mutateAsync(),
                  'The draft has been reset.',
                  'Could not reset the draft.'
                )
              )
                setResetOpen(false)
            },
            busy: reset.isPending,
          }
        : null,

    /** The pick being confirmed. */
    confirm: {
      player: confirming?.player ?? null,
      title: confirming ? `Draft ${confirming.player.player}?` : '',
      description: confirming
        ? `${confirming.player.player} (${confirming.player.club}) goes to ${name(confirming.slot.coachId)} with pick ${confirming.slot.overall}, round ${confirming.slot.round}.`
        : '',
      error,
      busy: pick.isPending,
      choose: (p: PoolPlayer) => {
        setError(null)
        if (next) setConfirming({ player: p, slot: next })
      },
      cancel: () => setConfirming(null),
      submit: makePick,
    },
  }
}
