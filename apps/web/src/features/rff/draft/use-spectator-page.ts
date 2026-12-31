import { useLiveStore } from '@/stores/live-store'
import { useSeason } from '@/lib/league/hooks'
import { draftSlot, draftState } from '@/lib/rff/draft'
import { board, liveLabels } from './board'

/** How many coaches to name after the one on the clock. */
const COMING_UP = 3

/**
 * The draft for a shared screen: the board and whose pick it is. It reads nothing about the person
 * signed in, so nothing private or for admins can turn up in a meeting.
 */
export function useSpectatorPage() {
  const query = useSeason(undefined, { pollWhenNotLive: true })
  const status = useLiveStore((s) => s.status)
  const season = query.data
  if (!season)
    return {
      ready: false as const,
      isLoading: query.isLoading,
      error: query.error,
    }

  const { order, picks, next, total } = draftState(season)
  const coach = (id: string) => order.find((c) => c.id === id)!
  const last = picks[picks.length - 1] as (typeof picks)[number] | undefined

  return {
    ready: true as const,
    title: `${season.season} draft`,
    live: { status, label: liveLabels[status] },
    /** The picks, once the draft opens. A page opened before then shows the message, and gets the board when it does. */
    board:
      season.status === 'setup'
        ? null
        : { order, rows: board(season, order, picks, next?.overall ?? null) },
    clock: next
      ? {
          coach: coach(next.coachId),
          detail: `Pick ${next.overall} of ${total}, round ${next.round}`,
        }
      : null,
    /** Shown in place of the clock. */
    message:
      season.status === 'setup'
        ? "The draft hasn't opened yet"
        : 'The draft is complete',
    comingUp: next
      ? Array.from(
          { length: Math.min(COMING_UP, total - next.overall) },
          (_, i) => {
            const slot = draftSlot(season, next.overall + 1 + i)
            return { overall: slot.overall, coach: coach(slot.coachId) }
          }
        )
      : [],
    lastPick: last
      ? {
          label: `Pick ${last.overall}, ${coach(last.coachId).name}`,
          player: last.player,
          club: last.club,
        }
      : null,
  }
}
