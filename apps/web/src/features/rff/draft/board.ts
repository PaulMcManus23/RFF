// What the draft page and the spectator view both show: the board and how live it is.
import type { LiveStatus } from '@/lib/league/gateway'
import type { DraftPick } from '@/lib/rff/draft'
import type { Coach, Season } from '@/lib/rff/types'

export type BoardCell = {
  key: string
  overall: number
  pick: DraftPick | null
  onClock: boolean
  /** Positions the signed-in coach says they could fill. Only ever set in their personal view. */
  tags?: string
}
export type BoardRow = { round: number; arrow: '→' | '←'; cells: BoardCell[] }

export const liveLabels: Record<LiveStatus, string> = {
  connecting: 'Connecting…',
  live: 'Live',
  polling: 'Updating every few seconds',
}

export function board(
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
