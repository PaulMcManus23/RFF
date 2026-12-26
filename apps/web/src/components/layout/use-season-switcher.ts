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

/** A button to the season before or after the one shown. Without a year there isn't one. */
export type SeasonStep = { year?: number; label: string; hint: string }

export type SeasonSwitcherView = {
  title: string
  subtitle: string
  options: SeasonOption[]
  /** Back and forward a season; null when there's nowhere to go. */
  steps: { back: SeasonStep; forward: SeasonStep } | null
  /** Set while the app shows a season other than the current one. */
  away: { message: string; backLabel: string } | null
}

const stepTo = (season: SeasonSummary | undefined, hint: string): SeasonStep =>
  season
    ? { year: season.year, label: `${season.year}`, hint: `${hint}: ${season.year}` }
    : { label: '', hint }

/** The seasons either side of the one shown. Years can have gaps, so it goes by the list. */
function stepsFrom(newestFirst: SeasonSummary[], shown: SeasonSummary | undefined) {
  if (!shown || newestFirst.length < 2) return null
  const at = newestFirst.indexOf(shown)
  return {
    back: stepTo(newestFirst[at + 1], 'Previous season'),
    forward: stepTo(newestFirst[at - 1], 'Next season'),
  }
}

/** What the season switcher shows. Pure, so it's tested without a router. */
export function seasonSwitcherView(
  seasons: SeasonSummary[],
  year: number | undefined,
  current: number | undefined
): SeasonSwitcherView {
  const newestFirst = [...seasons].sort((a, b) => b.year - a.year)
  const shown = seasons.find((s) => s.year === year)
  const away = shown !== undefined && current !== undefined && shown.year !== current
  return {
    title: shown ? `Season ${shown.year}` : 'Season',
    subtitle: !shown ? '' : away ? statusLabels[shown.status] : 'Current season',
    options: newestFirst.map((s) => ({
      year: s.year,
      label: `${s.year}`,
      note: s.year === current ? 'Current' : statusLabels[s.status],
      selected: s.year === year,
    })),
    steps: stepsFrom(newestFirst, shown),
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
    /** Handler for a back or forward button; undefined when there's no season that way. */
    goTo: ({ year: to }: SeasonStep) => (to === undefined ? undefined : () => choose(to)),
    backToCurrent: () => current !== undefined && choose(current),
  }
}
