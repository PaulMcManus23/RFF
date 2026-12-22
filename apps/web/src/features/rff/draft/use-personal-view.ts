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
  moveWish,
  noteWish,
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
  const item = (w: (typeof wishes)[number]) => ({
    key: playerKey(w),
    pick: { player: w.player, club: w.club },
    player: w.player,
    note: w.note,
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
    setNote: (note: string) => update((l) => noteWish(l, w, note)),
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
        player: p.player,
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
      summary: list.length
        ? `${available.length} of ${list.length} still available.`
        : 'Star players in the list to add them.',
      isWished: (p: PoolPlayer) => isWished(list, p),
      toggle: (p: PoolPlayer) => update((l) => toggleWish(l, p)),
      /** Who's left, best first. Moving one skips over players already taken. */
      available: available.map((w, i) => ({
        ...item(w),
        rank: i + 1,
      })),
      /** Puts one player where another one is, by their keys. */
      move: (key: string, toKey: string) => {
        const from = available.find((w) => playerKey(w) === key)
        const to = available.find((w) => playerKey(w) === toKey)
        if (from && to) update((l) => moveWish(l, from, to))
      },
      /** They keep their place in the list, so an undone pick puts them back where they were. */
      taken: wishes.filter((w) => w.takenBy).map(item),
    },
  }
}

export type PersonalView = NonNullable<ReturnType<typeof usePersonalView>>
export type TakenWish = PersonalView['wishes']['taken'][number]
export type AvailableWish = PersonalView['wishes']['available'][number]
