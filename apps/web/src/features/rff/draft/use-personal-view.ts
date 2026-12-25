import { useState } from 'react'
import { toast } from 'sonner'
import { useWishListStore, wishListKey } from '@/stores/wish-list-store'
import { usePlannedPositions } from '@/lib/league/hooks'
import { coachName, positionLabel } from '@/lib/rff/compute'
import { draftState } from '@/lib/rff/draft'
import { playerKey, type PoolPlayer } from '@/lib/rff/list-rules'
import { planCoverage, teamPositions } from '@/lib/rff/planned-positions'
import type { Season, SlotCode } from '@/lib/rff/types'
import {
  isWished,
  jottingOn,
  moveWish,
  noteWish,
  togglePosition,
  toggleWish,
  wishAvailability,
  type Wish,
} from '@/lib/rff/wish-list'
import { useDrawers } from './use-drawers'

/** The select's value for "no planned position" (a select can't have an empty value). */
export const NO_PLAN = 'none'

const NO_WISHES: Wish[] = []

/** Places filled at each position, with the emergencies counted together to keep it short. */
function coverage(season: Season, planned: SlotCode[]) {
  const all = planCoverage(season, planned)
  const emergencies = all.filter((c) => c.position.startsWith('E'))
  const groups = all
    .filter((c) => !c.position.startsWith('E'))
    .map((c) => ({
      short: c.position as string,
      name: positionLabel[c.position],
      planned: c.planned,
      needed: c.needed,
    }))
  if (emergencies.length)
    groups.push({
      short: 'Emerg',
      name: 'Emergencies',
      // Two for one position don't cover another.
      planned: emergencies.reduce(
        (n, c) => n + Math.min(c.planned, c.needed),
        0
      ),
      needed: emergencies.reduce((n, c) => n + c.needed, 0),
    })
  return groups.map((g) => ({
    key: g.short,
    label: `${g.short} ${g.planned}/${g.needed}`,
    name: `${g.name}: ${g.planned} of ${g.needed}`,
    filled: g.planned >= g.needed,
  }))
}

/**
 * A coach's own planning during the draft: where they'll play who they've drafted (kept by the API,
 * for them only) and their wish list (kept in this browser). Off until they turn it on, so sharing
 * the draft page doesn't give it away. Null for someone who doesn't coach this season.
 */
export function usePersonalView(
  season: Season | undefined,
  coachId: string | null
) {
  const [open, setOpen] = useState(false)
  const drawers = useDrawers()
  /** Positions the wish list is narrowed to (none: everyone). */
  const [filter, setFilter] = useState<SlotCode[]>([])
  const coaching = !!season?.coaches.some((c) => c.id === coachId)
  const plan = usePlannedPositions(
    season?.season,
    coaching && open ? coachId : null
  )
  const storeKey = wishListKey(season?.season ?? 0, coachId ?? '')
  const list = useWishListStore((s) => s.lists[storeKey]) ?? NO_WISHES
  const updateStore = useWishListStore((s) => s.update)

  if (!season || !coachId || !coaching) return null

  const update = (change: (l: Wish[]) => Wish[]) =>
    updateStore(storeKey, change)
  const planned = new Map(
    plan.data?.map((p) => [playerKey(p), p.position] as const)
  )
  const positionOf = (p: PoolPlayer) => planned.get(playerKey(p)) ?? null
  const mine = draftState(season).picks.filter((p) => p.coachId === coachId)
  const saving = plan.save.isPending ? playerKey(plan.save.variables) : null
  const wishes = wishAvailability(season, list)
  const available = wishes.filter((w) => !w.takenBy)
  const startingPositions = teamPositions(season).filter(
    (p) => !p.startsWith('E')
  )
  /** Tagged with any of the filter's positions. */
  const shown = (w: Wish) =>
    !filter.length || !!w.positions?.some((p) => filter.includes(p))
  /** A coach's note on a player, and the positions they could fill. The same in both tabs. */
  const jotting = (p: PoolPlayer) => {
    const { note, positions = [] } = jottingOn(list, p)
    return {
      player: p.player,
      note,
      setNote: (text: string) => update((l) => noteWish(l, p, text)),
      tags: startingPositions.map((position) => ({
        position,
        name: positionLabel[position],
        on: positions.includes(position),
        toggle: () => update((l) => togglePosition(l, p, position)),
      })),
    }
  }
  const item = (w: (typeof wishes)[number]) => ({
    key: playerKey(w),
    pick: { player: w.player, club: w.club },
    ...jotting(w),
    detail: [
      w.club,
      w.takenBy === null
        ? 'Available'
        : w.takenBy === coachId
          ? 'On your list'
          : `Taken by ${coachName(season, w.takenBy)}`,
    ]
      .filter(Boolean)
      .join(' · '),
    remove: () => update((l) => toggleWish(l, w)),
  })

  return {
    open,
    toggle: () => {
      setOpen(!open)
      drawers.show()
    },
    /** Closing them leaves the stars and planned positions showing. */
    drawers,

    /** For the coach's own picks on the board. */
    plannedLabel: (p: PoolPlayer) => {
      const position = open ? positionOf(p) : null
      return position ? positionLabel[position] : undefined
    },

    positions: {
      ready: !!plan.data,
      error: plan.error?.message ?? null,
      options: [
        { value: NO_PLAN, label: 'No position' },
        ...teamPositions(season).map((p) => ({
          value: p as string,
          label: positionLabel[p],
        })),
      ],
      players: mine.map((p) => ({
        key: playerKey(p),
        ...jotting(p),
        detail: `${p.club ?? 'No club'}, round ${p.round}`,
        value: positionOf(p) ?? NO_PLAN,
        saving: saving === playerKey(p),
        choose: async (value: string) => {
          const position = value === NO_PLAN ? null : (value as SlotCode)
          try {
            await plan.save.mutateAsync({
              player: p.player,
              club: p.club,
              position,
            })
            toast.success(
              position
                ? `${p.player} planned as ${positionLabel[position].toLowerCase()}.`
                : `${p.player} has no planned position.`
            )
          } catch (e) {
            toast.error(
              e instanceof Error ? e.message : 'Could not save the position.'
            )
          }
        },
      })),
      busy: plan.save.isPending,
      coverage: coverage(
        season,
        mine.flatMap((p) => positionOf(p) ?? [])
      ),
    },

    wishes: {
      summary: wishes.length
        ? `${available.length} of ${wishes.length} still available.`
        : 'Star players in the list to add them.',
      isWished: (p: PoolPlayer) => isWished(list, p),
      toggle: (p: PoolPlayer) => update((l) => toggleWish(l, p)),
      filters: wishes.length
        ? startingPositions.map((position) => ({
            position,
            name: `Show ${positionLabel[position].toLowerCase()} options`,
            on: filter.includes(position),
            toggle: () =>
              setFilter(
                filter.includes(position)
                  ? filter.filter((p) => p !== position)
                  : [...filter, position]
              ),
          }))
        : [],
      clearFilter: filter.length ? () => setFilter([]) : null,
      noMatches:
        wishes.length && !wishes.some(shown)
          ? `Nobody on your wish list is tagged ${filter.join(' or ')}.`
          : null,
      /**
       * Who's left, best first, numbered by their place in the whole list. Moving one skips over
       * players already taken or filtered out.
       */
      available: available
        .map((w, i) => ({ wish: w, rank: i + 1 }))
        .filter((x) => shown(x.wish))
        .map((x) => ({ ...item(x.wish), rank: x.rank })),
      /** Puts one player where another one is, by their keys. */
      move: (key: string, toKey: string) => {
        const from = available.find((w) => playerKey(w) === key)
        const to = available.find((w) => playerKey(w) === toKey)
        if (from && to) update((l) => moveWish(l, from, to))
      },
      /** They keep their place in the list, so an undone pick puts them back where they were. */
      taken: wishes.filter((w) => w.takenBy && shown(w)).map(item),
    },
  }
}

export type PersonalView = NonNullable<ReturnType<typeof usePersonalView>>
export type Jotting = Pick<
  PersonalView['positions']['players'][number],
  'player' | 'note' | 'setNote' | 'tags'
>
export type PositionToggle = Jotting['tags'][number]
export type TakenWish = PersonalView['wishes']['taken'][number]
export type AvailableWish = PersonalView['wishes']['available'][number]
