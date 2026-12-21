import { useSeason } from '@/lib/league/hooks'
import { scoringRuleText } from '@/lib/rff/stat-scoring'
import type { Position } from '@/lib/rff/types'

const positions: [Position, string][] = [
  ['F', 'Forward'],
  ['M', 'Midfielder'],
  ['T', 'Tackler'],
  ['R', 'Ruck'],
]

/** Rules page: the season's settings in words. */
export function useRulesPage() {
  const { data: season, isLoading, error } = useSeason()
  if (!season) return { ready: false as const, isLoading, error }
  const s = season.settings
  const items: [string, string][] = [
    ['Coaches', String(season.coaches.length)],
    ['Lineup', '3 forwards, 3 midfielders, 1 tackler, 1 ruck, plus one emergency per position'],
    ['Emergencies', 'Score only if a starter in the same position does not play'],
    ['Ladder', `Win ${s.pointsWin}, draw ${s.pointsDraw}. Level on points goes to points for.`],
    ['Score of the week', `$${s.sowAmount} to the round's highest score; ties share`],
    ['Entry', `$${s.entryFee} per coach`],
    ['Prize split', s.prizeSplit.map((p, i) => `${['1st', '2nd', '3rd'][i]} ${p * 100}%`).join(', ') + ' of the pool after SOW'],
    ['Finals', 'Top 4, page playoff'],
    ['Team changes', `${s.changesAllowed} a season; delisted players are dead`],
    ['Team deadline', "First bounce of the round's first game. Miss it and last week's team stands."],
  ]
  return {
    ready: true as const,
    description: `Season ${season.season} settings. The admin's ruling is final.`,
    items,
    scoring: positions.map(([pos, label]): [string, string] => [label, scoringRuleText(s.statPoints, pos)]),
    scoringNote:
      s.scoreEntry === 'stats'
        ? 'Scores are entered as stats; points are worked out from these values.'
        : 'Scores are entered as each player’s points.',
  }
}
