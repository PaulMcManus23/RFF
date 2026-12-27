import { useMemo, useState } from 'react'
import { useFormStore } from '@/stores/form-store'
import { aflIds } from '@/lib/rff/afl-profile'
import { playerKey } from '@/lib/rff/list-rules'
import {
  POSITIONS,
  ranksOf,
  trendOf,
  type Figures,
} from '@/lib/rff/player-form'
import type { ListEntry, PoolPlayer, Position, Season } from '@/lib/rff/types'
import { countOf } from '../format'
import { useFigures } from './use-figures'

export type FormPlayer = Pick<ListEntry | PoolPlayer, 'player' | 'club'>
export type FormSort = 'name' | Position

export const positionNames: Record<Position, string> = {
  F: 'Forward',
  M: 'Midfield',
  T: 'Tackler',
  R: 'Ruck',
}
const MINIMUMS = [1, 5, 10, 15, 20]
const minimumLabel = (games: number) =>
  games === 1 ? 'Any games' : `${games}+ games`

const gamesLabel = (figures: Figures, minimum: number) =>
  `${countOf(figures.games, 'game')}${figures.games < minimum ? ', unranked' : ''}`

function rowOf(figures: Figures, minimum: number, sort: FormSort) {
  const trend = sort === 'name' ? null : trendOf(figures, sort)
  return {
    games: gamesLabel(figures, minimum),
    cells: POSITIONS.map((pos) => ({
      pos,
      value: Math.round(figures.average[pos]),
      on: pos === sort,
    })),
    recent:
      sort === 'name' ? null : `last 5: ${Math.round(figures.recent[sort])}`,
    trend: trend && {
      up: trend === 'up',
      label: trend === 'up' ? 'Above their average' : 'Below their average',
    },
  }
}

/** Players' form on a list: figures for each player, sorting by position, and the season dialog. */
export function usePlayerForm(season: Season) {
  const { year, rounds, error, figures, minimum, figuresFor, bestFirst } =
    useFigures(season)
  const setMinimum = useFormStore((s) => s.setMinimum)
  const available = year !== null
  const [sort, setSort] = useState<FormSort>('name')
  const [shown, setShown] = useState<FormPlayer | null>(null)

  const ranks = useMemo(
    () => (figures ? ranksOf(figures, minimum) : null),
    [figures, minimum]
  )
  const idOf = aflIds(season)

  return {
    available,
    error: error ? "Couldn't load players' form." : null,
    note: available
      ? `${year} points a game, at ${season.season} scoring. Tap the figures for a player's season.`
      : null,
    sort: {
      value: sort,
      options: [
        { value: 'name' as FormSort, label: 'Name', title: 'Sort by last name' },
      ].concat(
        POSITIONS.map((pos) => ({
          value: pos,
          label: pos,
          title: `Best first: ${positionNames[pos].toLowerCase()}`,
        }))
      ),
      onChange: setSort,
    },
    minimum: {
      value: String(minimum),
      options: [
        ...new Set([
          ...MINIMUMS.filter((m) => m <= rounds),
          minimum,
        ]),
      ]
        .sort((a, b) => a - b)
        .map((m) => ({ value: String(m), label: minimumLabel(m) })),
      onChange: (games: string) => setMinimum(Number(games)),
    },
    /** What to show for a player: their figures, or why there are none. */
    of: (p: FormPlayer) => {
      if (!available) return null
      const found = figuresFor(p)
      if (found)
        return {
          ...rowOf(found, minimum, sort),
          missing: null,
          open: () => setShown(p),
          openLabel: `${p.player}'s season`,
        }
      const linked =
        idOf({ player: p.player, club: p.club ?? '' }) !== undefined
      return {
        missing: linked
          ? `No AFL games in ${year}`
          : 'Not linked to the AFL yet',
      }
    },
    /** "GCS · 19 games", or just the club without stats. */
    clubLine: (p: FormPlayer) => {
      const found = available ? figuresFor(p) : undefined
      return found ? `${p.club} · ${gamesLabel(found, minimum)}` : p.club
    },
    /** Best first at the chosen position; the order given when sorting by name. */
    sorted: <T extends FormPlayer>(players: T[]): T[] =>
      sort === 'name' ? players : bestFirst(players, sort),
    dialog:
      shown && ranks && figuresFor(shown)
        ? {
            key: playerKey({ player: shown.player, club: shown.club ?? '' }),
            season,
            player: shown,
            aflId: idOf({ player: shown.player, club: shown.club ?? '' })!,
            figures: figuresFor(shown)!,
            ranks,
            startAt: sort === 'name' ? null : sort,
            close: () => setShown(null),
          }
        : null,
  }
}

export type PlayerFormVm = ReturnType<typeof usePlayerForm>
export type PlayerFormRow = ReturnType<PlayerFormVm['of']>
export type PlayerFormDialogInfo = NonNullable<PlayerFormVm['dialog']>
