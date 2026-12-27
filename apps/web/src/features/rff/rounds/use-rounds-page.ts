import { useNavigate, useSearch } from '@tanstack/react-router'
import { CLUBS } from '@/lib/rff/afl-import'
import { byesOf } from '@/lib/rff/afl-rounds'
import { isFinal, scoreOfTheWeek } from '@/lib/rff/compute'
import { currentRound } from '@/lib/rff/fixture'
import { statusLabels } from '@/lib/rff/labels'
import type { Round } from '@/lib/rff/types'
import { isPastLockout, teamRounds } from '@/lib/rff/lineup-rules'
import { useSeason } from '@/lib/league/hooks'
import { useSeasonRole } from '@/lib/league/season-scope'
import { useNow } from '@/lib/league/use-now'
import { roundText } from '@/lib/rff/share-text'
import { copyText } from '@/lib/use-copy-text'
import { countingRules } from '../components/counting'
import { listOf, lockoutLabel } from '../format'

/** What a round with no score of the week says in its place. */
function noSowText(round: Round, now: Date) {
  if (round.locksAt && !isPastLockout(round, now)) return `Teams lock ${lockoutLabel(round.locksAt)}`
  return round.stage === 'regular' ? 'No score of the week yet' : 'Finals: no score-of-the-week prize'
}

/**
 * Rounds page: one round's teams and results (?round=N, else the round the league is up to), with
 * previous and next, and the way to change its teams and scores for whoever may.
 */
export function useRoundsPage() {
  const { data: season, isLoading, error } = useSeason()
  const { round: wanted } = useSearch({ strict: false })
  const role = useSeasonRole()
  const now = useNow()
  const navigate = useNavigate()
  if (!season) return { state: 'loading' as const, isLoading, error }

  const rounds = season.rounds
  if (!rounds.length)
    return {
      state: 'not-started' as const,
      description: `Season ${season.season} · ${statusLabels[season.status].toLowerCase()}`,
      message: `${season.season} has no rounds yet.`,
    }

  const current = rounds.find((r) => r.round === wanted) ?? currentRound(season, now)!
  const idx = rounds.indexOf(current)
  const go = (n: number) => void navigate({ to: '.', search: (prev) => ({ ...prev, round: n }) })
  const sow = current.stage === 'regular' ? scoreOfTheWeek(current, season.settings.teamScoring, isFinal(season, current)) : []
  const name = (id: string) => season.coaches.find((c) => c.id === id)?.name ?? id
  // Admins may change any team, a coach their own, while the round still takes teams.
  const mayEdit = (id: string) =>
    (role.isAdmin || id === role.coachId) && teamRounds(season, id, now, role.isAdmin).some((r) => r.round === current)
  // Anyone coaching this season enters scores, but only an admin can unlock a locked round for them.
  const mayScore = role.isAdmin || (!!role.coachId && !isFinal(season, current))

  return {
    state: 'ready' as const,
    season,
    title: current.name,
    round: current,
    sow: sow.length
      ? { text: `Score of the week: ${sow.map((s) => name(s.coach)).join(' & ')} with ${sow[0].score}` }
      : null,
    /** The round's results as text for the chat. */
    copy: () => copyText(roundText(season, current.round), `${current.name} results copied. Paste them into the chat.`),
    editTeam: (id: string) => (mayEdit(id) ? { coach: id, round: current.round } : null),
    enterScores: mayScore ? { round: current.round } : null,
    countingRule: countingRules[season.settings.teamScoring],
    noSowText: noSowText(current, now),
    aflByes: byesOf(season, current).length ? `AFL byes: ${listOf(byesOf(season, current).map((c) => CLUBS[c] ?? c))}.` : null,
    sowCoaches: sow.map((s) => s.coach),
    options: rounds.map((r) => ({ value: String(r.round), label: r.name })),
    value: String(current.round),
    choose: (v: string) => go(Number(v)),
    previous: idx > 0 ? () => go(rounds[idx - 1].round) : null,
    next: idx < rounds.length - 1 ? () => go(rounds[idx + 1].round) : null,
  }
}
