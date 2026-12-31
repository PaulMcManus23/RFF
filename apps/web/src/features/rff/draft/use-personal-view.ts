import { useState } from 'react'
import { useJottings } from '@/lib/league/use-jottings'
import { CLUBS } from '@/lib/rff/afl-import'
import { coachName, positionLabel } from '@/lib/rff/compute'
import { draftState } from '@/lib/rff/draft'
import { playerKey, type PoolPlayer } from '@/lib/rff/list-rules'
import { byeCover, positionCover, startingPositions } from '@/lib/rff/position-cover'
import type { Season, SlotCode } from '@/lib/rff/types'
import {
  isWished,
  jottingOn,
  matchesFilter,
  moveWish,
  noteWish,
  togglePosition,
  toggleSmokie,
  toggleWish,
  wishAvailability,
  type Wish,
  type WishFilter,
} from '@/lib/rff/wish-list'
import { countOf, listOf } from '../format'
import { useDrawers } from './use-drawers'

const NO_WISHES: Wish[] = []
const NO_FILTER: WishFilter = { positions: [], smokies: false }

/** Where the coach's changes are up to. */
const saveLabels = {
  saved: 'Saved to your account.',
  saving: 'Saving…',
  failed: 'Not saved yet.',
}

/** What a wish can be tagged with: positions, or S for a smokie (a long shot worth a look). */
type WishTag = SlotCode | 'S'

type Mine = { player: string; club: string | null; positions: SlotCode[] }

/** A round with AFL byes: which of the coach's players are off, and where that leaves them short. */
function byeRound({ round, name, clubs, off, short }: ReturnType<typeof byeCover<Mine>>[number]) {
  const shortAt = listOf(
    short.map((c) => `${positionLabel[c.position].toLowerCase()} (${c.could} for ${countOf(c.needed, 'spot')})`)
  )
  return {
    key: round,
    label: `R${round}`,
    /** The positions it leaves short, counted as the badges above count them. Null when it doesn't. */
    short: short.map((c) => `${c.position} ${c.could}/${c.needed}`).join(' · ') || null,
    name: `${name} byes${shortAt && `: short at ${shortAt}`}`,
    title: `${name} byes`,
    clubs: listOf(clubs.map((c) => CLUBS[c] ?? c)),
    off: off.length
      ? `Yours: ${listOf(off.map((p) => (p.positions.length ? `${p.player} (${p.positions.join(', ')})` : p.player)))}`
      : null,
    shortages: shortAt && `Short at ${shortAt}`,
  }
}

/**
 * A coach's own planning during the draft: their wish list, and a note and the positions they could
 * fill for any player (the API keeps them for the coach alone, on all their devices). Before the draft
 * opens the wish list is half the page, so it's always on. From then on it's in drawers, off until they
 * turn it on, so sharing the draft page doesn't give it away. Null for someone who doesn't coach this season.
 */
export function usePersonalView(
  season: Season | undefined,
  coachId: string | null
) {
  const [on, setOn] = useState(false)
  const planning = season?.status === 'setup'
  const open = planning || on
  const drawers = useDrawers()
  const [filter, setFilter] = useState(NO_FILTER)
  const coaching = !!season?.coaches.some((c) => c.id === coachId)
  const jottings = useJottings(
    season?.season ?? 0,
    coachId ?? '',
    coaching && open
  )
  const list = jottings.list ?? NO_WISHES

  if (!season || !coachId || !coaching) return null

  const positions = startingPositions(season)
  const { update } = jottings
  const couldFill = (p: PoolPlayer) => {
    const tagged = jottingOn(list, p).positions
    return positions.filter((x) => tagged.includes(x))
  }
  const mine = draftState(season).picks.filter((p) => p.coachId === coachId)
  const tagged: Mine[] = mine.map((p) => ({ player: p.player, club: p.club, positions: couldFill(p) }))
  const wishes = wishAvailability(season, list)
  const available = wishes.filter((w) => !w.takenBy)
  /** Nobody has any players before the draft opens, so there's nothing to say about who has whom. */
  const summary = planning
    ? wishes.length > 1
      ? `${wishes.length} players, best first. Drag them into order.`
      : '1 player.'
    : `${available.length} of ${wishes.length} still available.`
  const shown = (w: Wish) => matchesFilter(w, filter)
  /** A coach's note on a player, and the positions they could fill. The same in both tabs. */
  const jotting = (p: PoolPlayer) => {
    const { note } = jottingOn(list, p)
    const tagged = couldFill(p)
    return {
      player: p.player,
      note,
      setNote: (text: string) => update(() => noteWish(p, text)),
      tags: positions.map((position) => ({
        code: position as WishTag,
        name: positionLabel[position],
        tip: `Could play ${positionLabel[position].toLowerCase()}`,
        on: tagged.includes(position),
        toggle: () => update((l) => togglePosition(l, p, position)),
      })),
    }
  }
  /** Only the wish list marks smokies: once drafted, what matters is where they can play. */
  const wishJotting = (w: Wish) => {
    const shared = jotting(w)
    const smokie = {
      code: 'S' as const,
      name: 'Smokie',
      tip: 'Smokie: a long shot worth a look',
      on: w.smokie,
      toggle: () => update((l) => toggleSmokie(l, w)),
    }
    return { ...shared, tags: [...shared.tags, smokie] }
  }
  const filterToggle = (
    code: WishTag,
    name: string,
    on: boolean,
    toggled: Partial<WishFilter>
  ) => ({
    code,
    name,
    tip: name,
    on,
    toggle: () => setFilter({ ...filter, ...toggled }),
  })
  const positionFilter = (position: SlotCode) => {
    const on = filter.positions.includes(position)
    return filterToggle(
      position,
      `Show ${positionLabel[position].toLowerCase()} options`,
      on,
      {
        positions: on
          ? filter.positions.filter((p) => p !== position)
          : positions.filter((p) => p === position || filter.positions.includes(p)),
      }
    )
  }
  /** Why the filter leaves nobody. */
  const nobody = filter.positions.length
    ? `${filter.smokies ? 'No smokie' : 'Nobody'} on your wish list is tagged ${filter.positions.join(' or ')}.`
    : 'There are no smokies on your wish list.'
  const item = (w: (typeof wishes)[number]) => ({
    key: playerKey(w),
    pick: { player: w.player, club: w.club },
    ...wishJotting(w),
    detail: [
      w.club,
      planning
        ? null
        : w.takenBy === null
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
    /** Whether it can be turned off: not before the draft opens. */
    optional: !planning,
    toggle: () => {
      setOn(!on)
      drawers.show()
    },
    /** There's something to show and change. */
    ready: !!jottings.list,
    /** Why there isn't. */
    problem: jottings.error?.message ?? null,
    saved: saveLabels[jottings.state],
    /** The wish list's tab, with how many are on it: starring someone in the other tab shows here. */
    wishesLabel: wishes.length ? `Wish list (${wishes.length})` : 'Wish list',
    /** Closing them leaves the stars and planned positions showing. */
    drawers,

    /** The positions a pick could fill, for the coach's own picks on the board. */
    tagLabel: (p: PoolPlayer) =>
      (open &&
        couldFill(p)
          .map((x) => positionLabel[x])
          .join(', ')) ||
      undefined,

    positions: {
      players: mine.map((p) => ({
        key: playerKey(p),
        ...jotting(p),
        detail: `${p.club ?? 'No club'}, round ${p.round}`,
      })),
      coverage: positionCover(season, tagged.map((p) => p.positions)).map((c) => ({
        key: c.position,
        label: `${c.position} ${c.could}/${c.needed}`,
        name: `${positionLabel[c.position]}: ${c.could} could fill ${c.needed}`,
        filled: c.could >= c.needed,
      })),
      byes: {
        help: season.aflByes
          ? 'AFL byes. Rounds that leave you short at a position stand out.'
          : 'AFL byes aren’t in yet. An admin fetches them on the Fixture page.',
        rounds: byeCover(season, tagged).map(byeRound),
      },
    },

    wishes: {
      summary: wishes.length ? summary : 'Star players to add them here.',
      isWished: (p: PoolPlayer) => isWished(list, p),
      toggle: (p: PoolPlayer) => update((l) => toggleWish(l, p)),
      filters: wishes.length
        ? {
            /** Any of these. */
            positions: positions.map(positionFilter),
            /** And only smokies among them. */
            smokies: [
              filterToggle('S', 'Only show smokies', filter.smokies, {
                smokies: !filter.smokies,
              }),
            ],
          }
        : null,
      clearFilter:
        filter.positions.length || filter.smokies
          ? () => setFilter(NO_FILTER)
          : null,
      noMatches: wishes.length && !wishes.some(shown) ? nobody : null,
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
export type TagToggle = Jotting['tags'][number]
export type ByeRound = PersonalView['positions']['byes']['rounds'][number]
export type TakenWish = PersonalView['wishes']['taken'][number]
export type AvailableWish = PersonalView['wishes']['available'][number]
