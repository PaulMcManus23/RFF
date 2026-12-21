import {
  useSeasons,
  useSeasonYear,
  useShowSeason,
} from '@/lib/league/season-scope'
import { statusLabels } from '@/lib/rff/labels'
import type { SeasonSummary } from '@/lib/rff/seasons'

export type SeasonOption = {
  year: number
  label: string
  note: string
  selected: boolean
}

export type SeasonSwitcherView = {
  title: string
  subtitle: string
  options: SeasonOption[]
  /** Set while the app shows a season other than the current one. */
  away: { message: string; backLabel: string } | null
}

/** What the season switcher shows. Pure, so it's tested without a router. */
export function seasonSwitcherView(
  seasons: SeasonSummary[],
  year: number | undefined,
  current: number | undefined
): SeasonSwitcherView {
  const shown = seasons.find((s) => s.year === year)
  const away = shown !== undefined && current !== undefined && shown.year !== current
  return {
    title: shown ? `Season ${shown.year}` : 'Season',
    subtitle: !shown ? '' : away ? statusLabels[shown.status] : 'Current season',
    options: [...seasons]
      .sort((a, b) => b.year - a.year)
      .map((s) => ({
        year: s.year,
        label: `${s.year}`,
        note: s.year === current ? 'Current' : statusLabels[s.status],
        selected: s.year === year,
      })),
    away: away
      ? {
          message: `You're looking at ${shown.year} (${statusLabels[shown.status].toLowerCase()}).`,
          backLabel: `Back to ${current}`,
        }
      : null,
  }
}

/**
 * The sidebar's season switcher. Choosing a season puts it in the address (?season=2025), so
 * every page shows it and links keep it; choosing the current season takes it out again.
 */
export function useSeasonSwitcher() {
  const { data: seasons = [] } = useSeasons()
  const { year, current } = useSeasonYear()
  const choose = useShowSeason()
  return {
    ...seasonSwitcherView(seasons, year, current),
    choose,
    backToCurrent: () => current !== undefined && choose(current),
  }
}
