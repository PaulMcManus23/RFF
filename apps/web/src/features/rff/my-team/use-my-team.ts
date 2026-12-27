import { useState } from 'react'
import { useBlocker, useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useLatestSeason, useLeagueCommand, useSeason } from '@/lib/league/hooks'
import { isChanged } from '@/lib/league/http-gateway'
import { useSeasonRole } from '@/lib/league/season-scope'
import { useNow } from '@/lib/league/use-now'
import { CLUBS } from '@/lib/rff/afl-import'
import { byesOf, hasBye } from '@/lib/rff/afl-rounds'
import { positionLabel } from '@/lib/rff/compute'
import { POSITIONS } from '@/lib/rff/player-form'
import { scoringRuleText } from '@/lib/rff/stat-scoring'
import {
  defaultLineup,
  eligiblePlayers,
  isNamed,
  lineupOf,
  teamRounds,
  type SubmitLineup,
} from '@/lib/rff/lineup-rules'
import type { ListEntry, Position, Round, Season, SlotCode } from '@/lib/rff/types'
import { useFigures } from '../form/use-figures'
import { countOf, listOf, lockoutLabel } from '../format'

const keyOf = (p: { player: string; club: string | null }) => (p.player ? `${p.player}|${p.club}` : '')

type Team = NonNullable<SubmitLineup['was']>

/** The team a coach has named for a round, slot by slot. Empty when they haven't. */
function teamIn(season: Season, round: number, coachId: string): Team {
  const r = season.rounds.find((x) => x.round === round)
  const named = r ? lineupOf(r, coachId) : null
  return isNamed(named) ? named!.map((s) => (s.player ? { player: s.player, club: s.club } : null)) : []
}

const roundName = (r: Round) => (r.stage === 'regular' ? `Round ${r.round}` : r.name)

const STARTERS = { title: 'Starting eight', description: 'Three forwards, three mids, a tackler and a ruck.' }
const EMERGENCIES = { title: 'Emergencies', description: 'Optional. They cover a starter in the same position.' }

/** The position a slot plays ("EF" plays F), or null for an emergency who covers any. */
const positionOf = (code: SlotCode): Position | null => POSITIONS.find((p) => p === code.slice(-1)) ?? null

const positionNoun: Record<Position, string> = { F: 'a forward', M: 'a midfielder', T: 'a tackler', R: 'a ruck' }

/** A row's heading when it holds more than one of a position. */
const plural: Record<string, string> = { F: 'Forwards', M: 'Midfielders', T: 'Tacklers', R: 'Rucks' }

/**
 * My team: name a team for any round still open, starting from the team that would otherwise carry
 * over, and step from one round to the next. Players with an AFL bye that round can't be picked. An
 * admin can pick any coach, and any round still without scores: after its lockout, as an override.
 * The address can name both (?coach=billie&round=5), so a round's page can link to a team.
 */
export function useMyTeam() {
  const query = useSeason()
  const role = useSeasonRole()
  const now = useNow()
  const asked = useSearch({ strict: false })
  const navigate = useNavigate()
  const [draft, setDraft] = useState<{ picks: string[]; was: Team } | null>(null)
  const latest = useLatestSeason()
  const submit = useLeagueCommand((g, a: { year: number; lineup: SubmitLineup }) => g.submitLineup(a.year, a.lineup))
  const figures = useFigures(query.data, { thisSeasonOnly: true })
  // Another round, coach or season is a fresh page, which would drop what's been picked: ask first.
  const leaving = useBlocker({
    shouldBlockFn: ({ current, next }) => draft !== null && current.pathname === next.pathname,
    enableBeforeUnload: false,
    withResolver: true,
  })
  const season = query.data
  if (!season) return { ready: false as const, isLoading: query.isLoading, error: query.error }

  const admin = role.isAdmin
  const coaches = [...season.coaches].sort((a, b) => a.name.localeCompare(b.name))
  // Only an admin gets another coach's team, whatever the address says.
  const chosenCoach = admin ? coaches.find((c) => c.id === asked.coach)?.id : undefined
  const coachId = chosenCoach || role.coachId || (admin ? (coaches[0]?.id ?? '') : '')
  const mine = coachId === role.coachId
  const name = season.coaches.find((c) => c.id === coachId)?.name ?? coachId
  const coachPicker = admin
    ? {
        value: coachId,
        options: coaches.map((c) => ({ value: c.id, label: c.id === role.coachId ? `${c.name} (you)` : c.name })),
        onChange: (id: string) => void navigate({ to: '.', search: (prev) => ({ ...prev, coach: id, round: undefined }) }),
      }
    : null

  const rounds = teamRounds(season, coachId, now, admin)
  const chosen = rounds.find((r) => r.round.round === asked.round) ?? rounds.find((r) => !r.override) ?? rounds[0]
  if (!chosen)
    return {
      ready: true as const,
      open: false as const,
      title: mine ? 'My team' : `${name}'s team`,
      coachPicker,
      message: mine ? 'No round is open for teams right now.' : `${name} has no round to name a team for right now.`,
    }
  const { round, override } = chosen
  const goTo = (n: number) => void navigate({ to: '.', search: (prev) => ({ ...prev, round: n }) })
  const at = rounds.indexOf(chosen)
  const step = (by: number) => (rounds[at + by] ? () => goTo(rounds[at + by].round.round) : null)
  const roundPicker =
    rounds.length > 1
      ? {
          value: String(round.round),
          options: rounds.map((r) => {
            const off = eligiblePlayers(season, coachId, r.round.round).filter((p) => hasBye(season, r.round, p.club)).length
            return {
              value: String(r.round.round),
              label: roundName(r.round),
              note: [
                r.override ? 'locked, admin override' : null,
                isNamed(lineupOf(r.round, coachId)) ? 'named' : null,
                off ? `${off} on a bye` : null,
              ]
                .filter(Boolean)
                .join(' · '),
            }
          }),
          onChange: (v: string) => goTo(Number(v)),
          previous: step(-1),
          next: step(1),
        }
      : null

  const named = lineupOf(round, coachId)
  const fallback = defaultLineup(season, round.round, coachId)
  const players = eligiblePlayers(season, coachId, round.round)
  const byKey = new Map(players.map((p) => [keyOf(p), p]))
  const onBye = (p: { club: string | null }) => hasBye(season, round, p.club)
  // A player who has left the list since (delisted), or has a bye, starts blank for someone else to be picked.
  const before = isNamed(named) ? named! : fallback.slots
  const start = before.map((s) => (byKey.has(keyOf(s)) && !onBye(s) ? keyOf(s) : ''))
  const current = draft?.picks ?? start
  /** Who had each spot that's still blank because of a bye. */
  const missing = before.map((s, i) => (!current[i] && byKey.has(keyOf(s)) && onBye(s) ? s.player : null))
  const slots = season.settings.slots
  const startersPicked = slots.every((pos, i) => pos.length === 2 || current[i])
  const set = (i: number, value: string) =>
    setDraft({ picks: current.map((v, j) => (j === i ? value : v)), was: draft?.was ?? teamIn(season, round.round, coachId) })

  /** A player's points a game at a position, this season's or last year's. Null without stats. */
  const figuresAt = (p: { player: string; club: string | null }, position: Position | null) => {
    const found = position && figures.figuresFor(p)
    if (!found) return null
    return {
      average: found.average[position].toFixed(1),
      recent: found.recent[position].toFixed(1),
      /** Why they're below the rest: too few games to be ranked. */
      few: found.games < figures.minimum ? countOf(found.games, 'game') : null,
    }
  }
  /** Who can be picked for a slot: best first at its position, then anyone with too few games to rank, then anyone with a bye. */
  const choicesFor = (position: Position | null, slot: number) => {
    const best = position ? figures.bestFirst(players, position) : players
    return [...best.filter((p) => !onBye(p)), ...best.filter(onBye)].map((p: ListEntry) => ({
      value: keyOf(p),
      player: p.player,
      club: p.club ?? '',
      disabled: onBye(p) || (current.includes(keyOf(p)) && current[slot] !== keyOf(p)),
      bye: onBye(p),
      figures: figuresAt(p, position),
    }))
  }

  /** The team's slots of the codes `which` picks, each with its choice of players. */
  const slotsOf = (which: (code: SlotCode) => boolean) =>
    slots.flatMap((pos, i) => {
      if (!which(pos)) return []
      const position = positionOf(pos)
      const options = choicesFor(position, i)
      return [
        {
          key: i,
          id: `slot-${i}`,
          pos,
          label: positionLabel[pos],
          value: current[i],
          onChange: (v: string) => set(i, v),
          placeholder: missing[i] ? `${missing[i]} has a bye` : 'Pick a player',
          picked: options.find((o) => o.value === current[i]) ?? null,
          /** What the figures are, above the choices. Null until this season has stats. */
          figuresTitle: figures.year && position ? `${figures.year} points a game as ${positionNoun[position]}` : null,
          options,
        },
      ]
    })

  const rn = roundName(round)
  const until = round.locksAt ? `until ${lockoutLabel(round.locksAt)}, the first bounce` : 'until the round starts'
  const team = mine ? 'Your team' : `${name}'s team`
  const clubsOff = byesOf(season, round).map((c) => CLUBS[c] ?? c)
  const playersOff = missing.filter((p) => p !== null)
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
    playersOff.length ? `${listOf(playersOff)} ${playersOff.length === 1 ? 'has a bye, so that spot is' : 'have a bye, so those spots are'} open.` : null,
    override ? `${rn} has locked. As an admin you can still change this team until its scores go in.` : null,
  ]
    .filter(Boolean)
    .join(' ')

  const save = async () => {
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
      return true
    } catch (e) {
      // Told the team was changed: saving again goes over it, and Reset shows it.
      const now = isChanged(e) && latest(season.season)
      if (now) setDraft((cur) => cur && { ...cur, was: teamIn(now, round.round, coachId) })
      toast.error(e instanceof Error ? e.message : 'Could not save the team.')
      return false
    }
  }

  return {
    ready: true as const,
    open: true as const,
    title: mine ? 'My team' : `${name}'s team`,
    description: `${rn}, ${season.season} · pick from ${mine ? 'your' : 'their'} list${round.locksAt ? ` · teams lock ${lockoutLabel(round.locksAt)}` : ''}`,
    coachPicker,
    roundPicker,
    status,
    byes: clubsOff.length ? `AFL byes: ${listOf(clubsOff)}.` : null,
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
    save,
    /** Asks what to do with unsaved picks before going to another round, coach or season. */
    unsaved: {
      open: leaving.status === 'blocked',
      title: `Save ${mine ? 'your' : `${name}'s`} team for ${rn}?`,
      description: startersPicked ? "You've changed it since it was last saved." : 'It needs a player in every starting position before it can be saved.',
      canSave: startersPicked,
      saving: submit.isPending,
      stay: () => leaving.reset?.(),
      discard: () => leaving.proceed?.(),
      save: async () => ((await save()) ? leaving.proceed?.() : leaving.reset?.()),
    },
  }
}

export type MyTeamVm = Extract<ReturnType<typeof useMyTeam>, { ready: true; open: true }>
