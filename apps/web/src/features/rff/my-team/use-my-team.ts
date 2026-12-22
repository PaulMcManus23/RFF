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
  lineupOf,
  teamRounds,
  type SubmitLineup,
} from '@/lib/rff/lineup-rules'
import type { Position, Round, SlotCode } from '@/lib/rff/types'

const keyOf = (p: { player: string; club: string | null }) => (p.player ? `${p.player}|${p.club}` : '')

const roundName = (r: Round) => (r.stage === 'regular' ? `Round ${r.round}` : r.name)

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

/**
 * My team: name a team for a round, starting from the team that would otherwise carry over. An
 * admin can pick any coach, and any round still without scores: after its lockout, as an override.
 */
export function useMyTeam() {
  const query = useSeason()
  const role = useSeasonRole()
  const now = useNow()
  const [chosenCoach, setChosenCoach] = useState<string | null>(null)
  const [chosenRound, setChosenRound] = useState<number | null>(null)
  const [picks, setPicks] = useState<string[] | null>(null)
  const submit = useLeagueCommand((g, a: { year: number; lineup: SubmitLineup }) => g.submitLineup(a.year, a.lineup))
  const season = query.data
  if (!season) return { ready: false as const, isLoading: query.isLoading, error: query.error }

  const admin = role.isAdmin
  const coaches = [...season.coaches].sort((a, b) => a.name.localeCompare(b.name))
  const coachId = (admin && chosenCoach) || role.coachId || (admin ? (coaches[0]?.id ?? '') : '')
  const mine = coachId === role.coachId
  const name = season.coaches.find((c) => c.id === coachId)?.name ?? coachId
  const coachPicker = admin
    ? {
        value: coachId,
        options: coaches.map((c) => ({ value: c.id, label: c.id === role.coachId ? `${c.name} (you)` : c.name })),
        onChange: (id: string) => {
          setChosenCoach(id)
          setChosenRound(null)
          setPicks(null)
        },
      }
    : null

  const rounds = teamRounds(season, coachId, now, admin)
  const chosen = rounds.find((r) => r.round.round === chosenRound) ?? rounds.find((r) => !r.override) ?? rounds[0]
  if (!chosen)
    return {
      ready: true as const,
      open: false as const,
      title: mine ? 'My team' : `${name}'s team`,
      coachPicker,
      message: mine ? 'No round is open for teams right now.' : `${name} has no round to name a team for right now.`,
    }
  const { round, override } = chosen
  const roundPicker =
    admin && rounds.length > 1
      ? {
          value: String(round.round),
          options: rounds.map((r) => ({
            value: String(r.round.round),
            label: `${roundName(r.round)}${r.override ? ' (locked, admin override)' : ''}`,
          })),
          onChange: (v: string) => {
            setChosenRound(Number(v))
            setPicks(null)
          },
        }
      : null

  const named = lineupOf(round, coachId)
  const fallback = defaultLineup(season, round.round, coachId)
  const players = eligiblePlayers(season, coachId, round.round)
  const byKey = new Map(players.map((p) => [keyOf(p), p]))
  // A player named before they left the list (delisted since) starts blank, to be picked again.
  const start = (isNamed(named) ? named! : fallback.slots).map((s) => (byKey.has(keyOf(s)) ? keyOf(s) : ''))
  const current = picks ?? start
  const slots = season.settings.slots
  const startersPicked = slots.every((pos, i) => pos.length === 2 || current[i])
  const set = (i: number, value: string) => setPicks(current.map((v, j) => (j === i ? value : v)))

  const rn = roundName(round)
  const until = round.locksAt ? `until ${lockoutLabel(round.locksAt)}, the first bounce` : 'until the round starts'
  const team = mine ? 'Your team' : `${name}'s team`
  const status = [
    isNamed(named)
      ? override
        ? `${team} for ${rn} is in.`
        : `${team} for ${rn} is in. ${mine ? 'You' : 'It'} can ${mine ? 'change it' : 'be changed'} ${until}.`
      : fallback.from
        ? mine
          ? `You haven't named a team for ${rn}. If you don't, your Round ${fallback.from} team plays.`
          : `${name} hasn't named a team for ${rn}. If nobody does, their Round ${fallback.from} team plays.`
        : `Name ${mine ? 'your' : `${name}'s`} first team for ${rn}.`,
    override ? `${rn} has locked. As an admin you can still change this team until its scores go in.` : null,
  ]
    .filter(Boolean)
    .join(' ')

  return {
    ready: true as const,
    open: true as const,
    title: mine ? 'My team' : `${name}'s team`,
    description: `${rn}, ${season.season} · pick from ${mine ? 'your' : 'their'} list${round.locksAt ? ` · teams lock ${lockoutLabel(round.locksAt)}` : ''}`,
    coachPicker,
    roundPicker,
    status,
    override,
    privacy: mine
      ? "Other coaches can't see your team until the round locks."
      : `You're naming ${name}'s team as an admin. The activity log shows who made the change.`,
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
        override: override || undefined,
        picks: current.map((k) => (k ? { player: byKey.get(k)!.player, club: byKey.get(k)!.club } : null)),
      }
      try {
        await submit.mutateAsync({ year: season.season, lineup })
        setPicks(null)
        toast.success(mine ? `Team saved for ${rn}.` : `${name}'s team saved for ${rn}.`)
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Could not save the team.')
      }
    },
  }
}

export type MyTeamVm = Extract<ReturnType<typeof useMyTeam>, { ready: true; open: true }>
