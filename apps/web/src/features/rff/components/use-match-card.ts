import { useState } from 'react'
import { profileUrls } from '@/lib/rff/afl-profile'
import { resultOf, scoreLineup, type ScoredSlot } from '@/lib/rff/compute'
import type { Match, Season, Slot } from '@/lib/rff/types'
import { standingOf } from './counting'

/** Whose team to change, and for which round: the My team page's address. */
export type TeamAddress = { coach: string; round: number }

export type MatchCardInput = {
  season: Season
  match: Match
  sow?: string[]
  defaultOpen?: boolean
  /** Where a coach's team can be changed, for a page that offers it. Null when it can't be. */
  editTeam?: (coachId: string) => TeamAddress | null
}

/** What a slot's score reads: a starter with none is only out once the match has a result. */
const pointsLabel = (s: ScoredSlot, complete: boolean) => {
  if (s.dnp) return 'DNP'
  if (s.points !== null) return String(s.points)
  return complete && s.player && s.pos.length === 1 ? 'DNP' : '–'
}

/** A match: its teams, their totals, and which of each team's scores count. */
export function useMatchCard({ season, match, sow = [], defaultOpen = false, editTeam }: MatchCardInput) {
  const [open, setOpen] = useState(defaultOpen)
  const r = resultOf(season, match)
  const profileUrl = profileUrls(season)
  const bye = match.away === null

  const lineupVm = (slots: Slot[]) =>
    scoreLineup(slots, season.settings.teamScoring).slots.map((s, i) => {
      const standing = standingOf(s)
      const label = pointsLabel(s, r.complete)
      return {
        ...standing,
        key: i,
        firstEmergency: standing.isEmergency && slots[i - 1]?.pos.length === 1,
        player: s.player || 'Not named',
        club: s.club,
        profile: s.player ? profileUrl({ player: s.player, club: s.club ?? '' }) : undefined,
        note: s.note,
        ruledOut: !!s.dnp,
        muted: !s.counts && (standing.isEmergency || standing.beaten || !s.player || label === 'DNP'),
        pointsLabel: label,
      }
    })

  const sideVm = (id: string, slots: Slot[], total: number) => {
    const { name, draftPosition } = season.coaches.find((c) => c.id === id)!
    const address = editTeam?.(id)
    return {
      name,
      draftPosition,
      sow: sow.includes(id),
      // Nobody loses a bye, so its team isn't greyed out.
      lost: r.complete && !r.draw && !bye && r.winner !== id,
      total: r.complete || total ? String(total) : '–',
      lineup: lineupVm(slots),
      /** Shown in place of a lineup with nobody in it. */
      noTeam: slots.some((s) => s.player || s.points !== null) ? null : `${name} hasn’t named a team.`,
      edit: address ? { label: `Edit ${name}'s team`, search: address } : null,
    }
  }

  return {
    home: sideVm(match.home, match.homeLineup, r.homeTotal),
    away: match.away === null ? null : sideVm(match.away, match.awayLineup, r.awayTotal),
    middle: bye ? 'BYE' : r.draw ? 'DRAW' : 'v',
    open,
    toggleLabel: open ? 'Hide lineups' : 'Show lineups',
    toggle: () => setOpen((o) => !o),
  }
}

export type MatchCardSide = ReturnType<typeof useMatchCard>['home']
export type LineupSlot = MatchCardSide['lineup'][number]
