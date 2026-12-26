import { useState } from 'react'
import { toast } from 'sonner'
import { useLatestSeason, useLeagueCommand, useSeason } from '@/lib/league/hooks'
import { isChanged } from '@/lib/league/http-gateway'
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
import type { Position, Round, Season, SlotCode } from '@/lib/rff/types'

const keyOf = (p: { player: string; club: string | null }) => (p.player ? `${p.player}|${p.club}` : '')

type Team = NonNullable<SubmitLineup['was']>

/** The team a coach has named for a round, slot by slot. Empty when they haven't. */
function teamIn(season: Season, round: number, coachId: string): Team {
  const r = season.rounds.find((x) => x.round === round)
  const named = r ? lineupOf(r, coachId) : null
  return isNamed(named) ? named!.map((s) => (s.player ? { player: s.player, club: s.club } : null)) : []
}

const roundName = (r: Round) => (r.stage === 'regular' ? `Round ${r.round}` : r.name)

/** A lockout time as coaches read it, in their own time zone: "Thu, 12 Mar, 7:40 pm". */
export const lockoutLabel = (iso: string) =>
  new Intl.DateTimeFormat('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

const STARTERS = { title: 'Starting eight', description: 'Three forwards, three mids, a tackler and a ruck.' }
const EMERGENCIES = { title: 'Emergencies', description: 'Optional. They cover a starter in the same position.' }

/** A row's heading when it holds more than one of a position. */
const plural: Record<string, string> = { F: 'Forwards', M: 'Midfielders', T: 'Tacklers', R: 'Rucks' }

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
  const [draft, setDraft] = useState<{ picks: string[]; was: Team } | null>(null)
  const latest = useLatestSeason()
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
          setDraft(null)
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
            setDraft(null)
          },
        }
      : null

  const named = lineupOf(round, coachId)
  const fallback = defaultLineup(season, round.round, coachId)
  const players = eligiblePlayers(season, coachId, round.round)
  const byKey = new Map(players.map((p) => [keyOf(p), p]))
  // A player named before they left the list (delisted since) starts blank, to be picked again.
  const start = (isNamed(named) ? named! : fallback.slots).map((s) => (byKey.has(keyOf(s)) ? keyOf(s) : ''))
  const current = draft?.picks ?? start
  const slots = season.settings.slots
  const startersPicked = slots.every((pos, i) => pos.length === 2 || current[i])
  const set = (i: number, value: string) =>
    setDraft({ picks: current.map((v, j) => (j === i ? value : v)), was: draft?.was ?? teamIn(season, round.round, coachId) })

  /** The team's slots of the codes `which` picks, each with its choice of players. */
  const slotsOf = (which: (code: SlotCode) => boolean) =>
    slots.flatMap((pos, i) =>
      which(pos)
        ? [
            {
              key: i,
              id: `slot-${i}`,
              pos,
              label: positionLabel[pos],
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
    )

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
    starters: {
      ...STARTERS,
      // One row per position, in slot order: three forwards side by side, then three mids, and so on.
      // A position with one slot takes half a row, so the tackler and ruck sit side by side.
      rows: [...new Set(slots.filter((pos) => pos.length === 1))].map((pos) => {
        const row = slotsOf((code) => code === pos)
        return {
          key: pos,
          title: row.length > 1 ? (plural[pos] ?? positionLabel[pos]) : positionLabel[pos],
          rule: scoringRuleText(season.settings.statPoints, pos as Position),
          width: row.length > 1 ? ('full' as const) : ('half' as const),
          columns: Math.min(row.length, 3) as 1 | 2 | 3,
          // Numbered when there's more than one, so each picker has its own name: "Forward 2".
          slots: row.map((slot, n) => (row.length > 1 ? { ...slot, label: `${slot.label} ${n + 1}` } : slot)),
        }
      }),
    },
    emergencies: { ...EMERGENCIES, slots: slotsOf((code) => code.length === 2) },
    canReset: draft !== null,
    reset: () => setDraft(null),
    canSave: draft !== null && startersPicked && !submit.isPending,
    saving: submit.isPending,
    save: async () => {
      const lineup: SubmitLineup = {
        round: round.round,
        coachId,
        override: override || undefined,
        was: draft?.was,
        picks: current.map((k) => (k ? { player: byKey.get(k)!.player, club: byKey.get(k)!.club } : null)),
      }
      try {
        await submit.mutateAsync({ year: season.season, lineup })
        setDraft(null)
        toast.success(mine ? `Team saved for ${rn}.` : `${name}'s team saved for ${rn}.`)
      } catch (e) {
        // Told the team was changed: saving again goes over it, and Reset shows it.
        const now = isChanged(e) && latest(season.season)
        if (now) setDraft((cur) => cur && { ...cur, was: teamIn(now, round.round, coachId) })
        toast.error(e instanceof Error ? e.message : 'Could not save the team.')
      }
    },
  }
}

export type MyTeamVm = Extract<ReturnType<typeof useMyTeam>, { ready: true; open: true }>
