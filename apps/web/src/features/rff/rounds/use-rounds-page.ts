import { useNavigate, useSearch } from '@tanstack/react-router'
import { isFinal, scoreOfTheWeek } from '@/lib/rff/compute'
import { statusLabels } from '@/lib/rff/labels'
import { useSeason } from '@/lib/league/hooks'
import { roundText } from '@/lib/rff/share-text'
import { copyText } from '@/lib/use-copy-text'
import { countingRules } from '../components/counting'

/** Rounds page: one round's results (?round=N, else the latest), with previous and next. */
export function useRoundsPage() {
  const { data: season, isLoading, error } = useSeason()
  const { round: wanted } = useSearch({ strict: false })
  const navigate = useNavigate()
  if (!season) return { state: 'loading' as const, isLoading, error }

  const rounds = season.rounds
  if (!rounds.length)
    return {
      state: 'not-started' as const,
      description: `Season ${season.season} · ${statusLabels[season.status].toLowerCase()}`,
      message: `${season.season} has no rounds yet.`,
    }

  const current = rounds.find((r) => r.round === wanted) ?? rounds[rounds.length - 1]
  const idx = rounds.indexOf(current)
  const go = (n: number) => void navigate({ to: '.', search: (prev) => ({ ...prev, round: n }) })
  const sow = current.stage === 'regular' ? scoreOfTheWeek(current, season.settings.teamScoring, isFinal(season, current)) : []
  const name = (id: string) => season.coaches.find((c) => c.id === id)?.name ?? id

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
    countingRule: countingRules[season.settings.teamScoring],
    noSowText: 'Finals: no score-of-the-week prize',
    sowCoaches: sow.map((s) => s.coach),
    options: rounds.map((r) => ({ value: String(r.round), label: r.name })),
    value: String(current.round),
    choose: (v: string) => go(Number(v)),
    previous: idx > 0 ? () => go(rounds[idx - 1].round) : null,
    next: idx < rounds.length - 1 ? () => go(rounds[idx + 1].round) : null,
  }
}
