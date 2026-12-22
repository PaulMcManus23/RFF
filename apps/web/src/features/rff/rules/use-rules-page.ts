import { useSeason } from '@/lib/league/hooks'
import { scoringRuleText } from '@/lib/rff/stat-scoring'
import type { Position, SeasonSettings, SlotCode, TeamScoring } from '@/lib/rff/types'
import { aud, ordinal, percent } from '../format'

const positions: [Position, string, string][] = [
  ['F', 'Forward', 'forwards'],
  ['M', 'Midfielder', 'midfielders'],
  ['T', 'Tackler', 'tacklers'],
  ['R', 'Ruck', 'rucks'],
]

const anyPositionRule: [string, string] = ['Emergencies', 'Score only if a starter does not play, in any position; the first emergency comes in first']

/** "3 forwards, 3 midfielders, 1 tackler, 1 ruck, plus one emergency per position", from the season's slots. */
function lineupText(slots: SlotCode[]): string {
  const count = (code: SlotCode) => slots.filter((s) => s === code).length
  const starters = positions
    .filter(([pos]) => count(pos) > 0)
    .map(([pos, one, many]) => `${count(pos)} ${count(pos) === 1 ? one.toLowerCase() : many}`)
  const emergencies = positions.filter(([pos]) => count(`E${pos}` as SlotCode) > 0)
  const any = count('EA')
  const bench =
    emergencies.length === 0
      ? any
        ? `, plus ${any} ${any === 1 ? 'emergency' : 'emergencies'} for any position`
        : ''
      : emergencies.length === starters.length && emergencies.every(([pos]) => count(`E${pos}` as SlotCode) === 1)
        ? ', plus one emergency per position'
        : `, plus emergencies at ${emergencies.map(([, one]) => one.toLowerCase()).join(', ')}`
  return starters.join(', ') + bench
}

/** How a team's score is made up (strategy map on the season's team scoring). */
const teamScoringRule: Record<TeamScoring, [string, string]> = {
  emergencies: ['Emergencies', 'Score only if a starter in the same position does not play'],
  'best-of': ['Team score', 'At each position the highest scores count, as many as there are starters; the emergency is in the running'],
}

const finalsRule: Record<SeasonSettings['finalsFormat'], string> = {
  top4: 'Top 4, page playoff',
  top5: 'Top 5, McIntyre final five',
  top6: 'Top 6',
}

const drawnFinalRule: Record<SeasonSettings['drawnFinal'], string> = {
  'higher-seed': 'A drawn final goes to the higher-placed side on the ladder',
  'points-for': 'A drawn final goes to the side with more points for over the season, then the higher-placed side',
}

/** Rules page: the season's settings in words. */
export function useRulesPage() {
  const { data: season, isLoading, error } = useSeason()
  if (!season) return { ready: false as const, isLoading, error }
  const s = season.settings
  const hasByes = season.rounds.some((r) => r.matches.some((m) => m.away === null))
  const items: [string, string][] = [
    ['Coaches', String(season.coaches.length)],
    ['Lineup', lineupText(s.slots)],
    s.teamScoring === 'emergencies' && s.slots.includes('EA') ? anyPositionRule : teamScoringRule[s.teamScoring],
    ['Ladder', `Win ${s.pointsWin}, draw ${s.pointsDraw}${hasByes ? `, bye ${s.pointsBye}` : ''}. Level on points goes to points for.`],
    ['Score of the week', `${aud(s.sowAmount)} to the round's highest score; ties share`],
    ['Entry', `${aud(s.entryFee)} per coach`],
    ['Prize split', s.prizeSplit.map((p, i) => `${ordinal(i)} ${percent(p)}`).join(', ') + ' of the pool after SOW'],
    ['Finals', finalsRule[s.finalsFormat]],
    ['Drawn final', drawnFinalRule[s.drawnFinal]],
    ['Team changes', `${s.changesAllowed} a season; delisted players are dead`],
    ['Team deadline', "First bounce of the round's AFL round. Miss it and last round's team stands."],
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
