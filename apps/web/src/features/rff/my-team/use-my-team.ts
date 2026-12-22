import { useState } from 'react'
import { toast } from 'sonner'
import { useLeagueCommand, useSeason } from '@/lib/league/hooks'
import { useSeasonRole } from '@/lib/league/season-scope'
import { useNow } from '@/lib/league/use-now'
import { positionLabel } from '@/lib/rff/compute'
import { scoringRuleText } from '@/lib/rff/stat-scoring'
import {
  defaultLineup,
  eligiblePlayers,
  isNamed,
  isOpenForTeams,
  lineupOf,
  seatOf,
  type SubmitLineup,
} from '@/lib/rff/lineup-rules'
import type { Position, Round, Season, SlotCode } from '@/lib/rff/types'

const keyOf = (p: { player: string; club: string | null }) => (p.player ? `${p.player}|${p.club}` : '')

const roundName = (r: Round) => (r.stage === 'regular' ? `Round ${r.round}` : r.name)

/** The next round this coach plays that's still open for teams. */
export function upcomingRound(season: Season, coachId: string, now: Date): Round | null {
  return (
    [...season.rounds]
      .sort((a, b) => a.round - b.round)
      .find((r) => isOpenForTeams(season, r.round, now) && seatOf(r, coachId) !== null) ?? null
  )
}

/** A lockout time as coaches read it, in their own time zone: "Thu, 12 Mar, 7:40 pm". */
export const lockoutLabel = (iso: string) =>
  new Intl.DateTimeFormat('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

const groups: { title: string; codes: SlotCode[]; wide: boolean; description: string }[] = [
  { title: 'Starting eight', codes: ['F', 'M', 'T', 'R'], wide: true, description: 'Three forwards, three mids, a tackler and a ruck.' },
  {
    title: 'Emergencies',
    codes: ['EF', 'EM', 'ET', 'ER', 'EA'],
    wide: false,
    description: 'Optional. They cover a starter in the same position.',
  },
]

/** My team: name a team for the next round, starting from the team that would otherwise carry over. */
export function useMyTeam() {
  const query = useSeason()
  const coachId = useSeasonRole().coachId ?? ''
  const now = useNow()
  const [picks, setPicks] = useState<string[] | null>(null)
  const submit = useLeagueCommand((g, a: { year: number; lineup: SubmitLineup }) => g.submitLineup(a.year, a.lineup))
  const season = query.data
  if (!season) return { ready: false as const, isLoading: query.isLoading, error: query.error }

  const round = upcomingRound(season, coachId, now)
  if (!round) return { ready: true as const, open: false as const, message: 'No round is open for teams right now.' }

  const named = lineupOf(round, coachId)
  const fallback = defaultLineup(season, round.round, coachId)
  const start = isNamed(named) ? named! : fallback.slots
  const current = picks ?? start.map(keyOf)
  const players = eligiblePlayers(season, coachId, round.round)
  const byKey = new Map(players.map((p) => [keyOf(p), p]))
  const slots = season.settings.slots
  const startersPicked = slots.every((pos, i) => pos.length === 2 || current[i])
  const set = (i: number, value: string) => setPicks(current.map((v, j) => (j === i ? value : v)))

  const until = round.locksAt ? `until ${lockoutLabel(round.locksAt)}, the first bounce` : 'until the round starts'
  const status = isNamed(named)
    ? `Your team for ${roundName(round)} is in. You can change it ${until}.`
    : fallback.from
      ? `You haven't named a team for ${roundName(round)}. If you don't, your Round ${fallback.from} team plays.`
      : `Name your first team for ${roundName(round)}.`

  return {
    ready: true as const,
    open: true as const,
    title: 'My team',
    description: `${roundName(round)}, ${season.season} · pick from your list${round.locksAt ? ` · teams lock ${lockoutLabel(round.locksAt)}` : ''}`,
    status,
    named: isNamed(named),
    groups: groups.map((g) => ({
      ...g,
      slots: slots.flatMap((pos, i) =>
        g.codes.includes(pos)
          ? [
              {
                key: i,
                id: `slot-${i}`,
                pos,
                label: positionLabel[pos],
                rule: pos.length === 1 ? scoringRuleText(season.settings.statPoints, pos as Position) : null,
                value: current[i],
                onChange: (v: string) => set(i, v),
                options: players.map((p) => ({
                  value: keyOf(p),
                  player: p.player,
                  club: p.club ?? '',
                  disabled: current.includes(keyOf(p)) && current[i] !== keyOf(p),
                })),
              },
            ]
          : []
      ),
    })),
    canReset: picks !== null,
    reset: () => setPicks(null),
    canSave: picks !== null && startersPicked && !submit.isPending,
    saving: submit.isPending,
    save: async () => {
      const lineup: SubmitLineup = {
        round: round.round,
        coachId,
        picks: current.map((k) => (k ? { player: byKey.get(k)!.player, club: byKey.get(k)!.club } : null)),
      }
      try {
        await submit.mutateAsync({ year: season.season, lineup })
        setPicks(null)
        toast.success(`Team saved for ${roundName(round)}.`)
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Could not save your team.')
      }
    },
  }
}

export type MyTeamVm = Extract<ReturnType<typeof useMyTeam>, { ready: true; open: true }>
