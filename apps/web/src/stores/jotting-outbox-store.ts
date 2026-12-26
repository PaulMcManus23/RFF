import { create } from 'zustand'
import { mergeWishChanges, type WishChange } from '@/lib/rff/wish-list'

const KEY = 'rff.jotting-outbox'

type Box = {
  /** With the API now. */
  sending: WishChange[]
  /** Made since. */
  waiting: WishChange[]
  /** The last save didn't work. The changes are still here, waiting. */
  failed: boolean
}
type Boxes = Record<string, Box>

const EMPTY: Box = { sending: [], waiting: [], failed: false }

/** One for each coach and season, so people sharing a browser don't share it. */
export const outboxKey = (year: number, coachId: string) => `${year}|${coachId}`

/** Kept for this tab, so a change isn't lost if signing in again or a reload interrupts its save. */
function load(): Boxes {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Record<
      string,
      WishChange[]
    >
    return Object.fromEntries(
      Object.entries(kept).map(([key, waiting]) => [key, { ...EMPTY, waiting }])
    )
  } catch {
    return {}
  }
}

function keep(boxes: Boxes) {
  try {
    sessionStorage.setItem(
      KEY,
      JSON.stringify(
        Object.fromEntries(
          Object.entries(boxes)
            .map(([k, b]) => [k, mergeWishChanges(b.sending, b.waiting)])
            .filter(([, changes]) => changes.length)
        )
      )
    )
  } catch {
    // storage unavailable (private mode): they last until the page reloads
  }
}

/** Changes to a coach's draft jottings that the API doesn't have yet. */
export const useJottingOutbox = create<{
  boxes: Boxes
  box: (key: string) => Box
  add: (key: string, changes: WishChange[]) => void
  /** Moves what's waiting to sending, and returns it. */
  send: (key: string) => WishChange[]
  sent: (key: string) => void
  failed: (key: string) => void
}>()((set, get) => {
  const put = (key: string, box: Box) => {
    const boxes = { ...get().boxes, [key]: box }
    set({ boxes })
    keep(boxes)
  }
  const box = (key: string) => get().boxes[key] ?? EMPTY
  return {
    boxes: load(),
    box,
    add: (key, changes) =>
      put(key, {
        sending: box(key).sending,
        waiting: mergeWishChanges(box(key).waiting, changes),
        failed: false,
      }),
    send: (key) => {
      const sending = box(key).waiting
      put(key, { sending, waiting: [], failed: false })
      return sending
    },
    sent: (key) => put(key, { ...box(key), sending: [] }),
    failed: (key) =>
      put(key, {
        sending: [],
        waiting: mergeWishChanges(box(key).sending, box(key).waiting),
        failed: true,
      }),
  }
})
