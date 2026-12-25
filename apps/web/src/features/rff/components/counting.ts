// How a score that counts toward a team's total looks beside one that doesn't, on every page.
import type { ScoredSlot } from '@/lib/rff/compute'
import type { TeamScoring } from '@/lib/rff/types'

export const countingRules: Record<TeamScoring, string> = {
  'best-of': 'the best scores at each position, emergencies included',
  emergencies: 'starters, and emergencies who come in for them',
}

export type Standing = { pos: string; isEmergency: boolean; counts: boolean; beaten: boolean }

export const standingOf = (s: ScoredSlot): Standing => ({
  pos: s.pos,
  isEmergency: s.pos.length === 2,
  counts: s.counts,
  /** Scored, but better scores (or a starter) took the place. */
  beaten: s.points !== null && !s.dnp && !s.counts,
})

export const scoreStyle = (s: Pick<Standing, 'counts' | 'beaten'>) =>
  s.beaten ? 'text-muted-foreground line-through' : s.counts ? 'font-semibold' : ''
