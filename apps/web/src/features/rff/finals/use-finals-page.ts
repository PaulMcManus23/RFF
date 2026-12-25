import { useSeason } from '@/lib/league/hooks'
import { ladder } from '@/lib/rff/compute'
import { placings } from '@/lib/rff/finals'
import type { Match, Season, SeasonSettings, Stage } from '@/lib/rff/types'
import { countingRules } from '../components/counting'

type Week = {
  stage: Stage
  title: string
  notes: (grandFinal: string) => string[]
}
type FormatView = { qualifiers: number; description: string; weeks: Week[] }

/** How each finals format reads on the page (strategy map; the grand final is added after). */
const top4: FormatView = {
  qualifiers: 4,
  description: 'Top 4, page playoff. The format is a season setting.',
  weeks: [
    {
      stage: 'finals1',
      title: 'Week 1',
      notes: (gf) => [
        `1st v 2nd: winner straight to the ${gf}`,
        '3rd v 4th: loser is out',
      ],
    },
    {
      stage: 'prelim',
      title: 'Preliminary final',
      notes: () => ['Loser of 1v2 v winner of 3v4. Loser finishes 3rd.'],
    },
  ],
}

const formats: Record<SeasonSettings['finalsFormat'], FormatView> = {
  top4,
  top5: {
    qualifiers: 5,
    description: 'Top 5, McIntyre final five. The format is a season setting.',
    weeks: [
      {
        stage: 'finals1',
        title: 'Week 1',
        notes: () => [
          '2nd v 3rd: loser plays again in week 2',
          '4th v 5th: loser is out',
        ],
      },
      {
        stage: 'finals2',
        title: 'Week 2',
        notes: (gf) => [
          `1st v winner of 2v3: winner straight to the ${gf}`,
          'Loser of 2v3 v winner of 4v5: loser is out',
        ],
      },
      {
        stage: 'prelim',
        title: 'Preliminary final',
        notes: () => [
          "Loser of 1st's game v the other week 2 winner. Loser finishes 3rd.",
        ],
      },
    ],
  },
  // Not built yet: shown as a top 4 until it is.
  top6: top4,
}

export type FinalsSection = {
  title: string
  games: { match: Match; note: string }[]
}

/** Finals page: the bracket for the season's finals format, the premiers and the qualifiers. */
export function useFinalsPage() {
  const { data: season, isLoading, error } = useSeason()
  if (!season) return { state: 'loading' as const, isLoading, error }

  const format = formats[season.settings.finalsFormat] ?? formats.top4
  if (!season.rounds.some((r) => r.stage === 'regular'))
    return {
      state: 'not-started' as const,
      description: format.description,
      message: `The ${season.season} finals follow the regular season.`,
    }

  const round = (stage: Stage) => season.rounds.find((r) => r.stage === stage)
  const gf = round('grand')
  const gfName = gf?.name ?? 'Grand final'
  const first = Math.round(season.settings.prizeSplit[0] * 100)
  const sections: FinalsSection[] = [
    ...format.weeks.map((w) => {
      const notes = w.notes(gf?.name ?? 'GF')
      return {
        title: w.title,
        games: (round(w.stage)?.matches ?? []).map((match, i) => ({
          match,
          note: notes[i] ?? '',
        })),
      }
    }),
    {
      title: gfName,
      games: (gf?.matches ?? []).map((match) => ({
        match,
        note: `Winner takes ${first}% of the prize pool.`,
      })),
    },
  ]
  const champion = season.coaches.find((c) => c.id === placings(season).first)

  return {
    state: 'ready' as const,
    season: season as Season,
    description: format.description,
    premiers:
      champion && gf
        ? { coach: champion, label: `${season.season} premiers · ${gf.name}` }
        : undefined,
    sections,
    qualifiers: ladder(season)
      .slice(0, format.qualifiers)
      .map((r) => r.coach),
    grandFinal: gf?.matches[0]
      ? {
          name: gf.name,
          match: gf.matches[0],
          countingRule: countingRules[season.settings.teamScoring],
        }
      : undefined,
  }
}
