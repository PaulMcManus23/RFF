import { useCallback, useEffect, useRef } from 'react'
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import { outboxKey, useJottingOutbox } from '@/stores/jotting-outbox-store'
import {
  applyWishChanges,
  type Wish,
  type WishChange,
} from '@/lib/rff/wish-list'
import { useLeagueGateway } from './gateway-context'

/** How long to wait for more changes (someone typing a note) before saving. */
const SAVE_AFTER_MS = 600

/**
 * A coach's own wish list and notes, the same on every device. A change shows at once and is saved
 * soon after, as only what's different, so changes made on two devices both stay. Fetched again when
 * the personal view opens and when the app comes back to the front.
 */
export function useJottings(year: number, coachId: string, wanted: boolean) {
  const gateway = useLeagueGateway()
  const qc = useQueryClient()
  const key = outboxKey(year, coachId)
  // eslint-disable-next-line @tanstack/query/exhaustive-deps -- one gateway per app
  const query = useQuery({
    queryKey: ['jottings', year, coachId],
    queryFn: wanted ? () => gateway.getJottings(year, coachId) : skipToken,
    staleTime: 0,
  })
  const { mutateAsync } = useMutation({
    mutationFn: (changes: WishChange[]) =>
      gateway.saveJottings(year, coachId, changes),
  })
  const box = useJottingOutbox((s) => s.boxes[key])
  const mounted = useRef(true)

  const save = useCallback(() => {
    const queryKey = ['jottings', year, coachId]
    const outbox = useJottingOutbox.getState()
    async function send() {
      // One save at a time, so they arrive in order.
      if (outbox.box(key).sending.length || !outbox.box(key).waiting.length)
        return
      try {
        const saved = await mutateAsync(outbox.send(key))
        // A fetch that began before this save would bring back the list without it.
        await qc.cancelQueries({ queryKey })
        qc.setQueryData<Wish[]>(queryKey, saved)
        outbox.sent(key)
        // Nothing else will save what was changed meanwhile once the page has gone.
        if (!mounted.current) void send()
      } catch (e) {
        outbox.failed(key)
        toast.error("Your draft notes aren't saved yet.", {
          id: 'jottings',
          description: e instanceof Error ? e.message : undefined,
          action: { label: 'Try again', onClick: () => void send() },
        })
      }
    }
    void send()
  }, [key, mutateAsync, qc, year, coachId])

  const due = !!box?.waiting.length && !box.sending.length && !box.failed
  useEffect(() => {
    if (!due) return
    const timer = setTimeout(save, SAVE_AFTER_MS)
    return () => clearTimeout(timer)
  }, [due, box?.waiting, save])

  // Don't wait when the page is left or the app goes to the back: a phone may not come back to it.
  useEffect(() => {
    mounted.current = true
    document.addEventListener('visibilitychange', save)
    return () => {
      mounted.current = false
      document.removeEventListener('visibilitychange', save)
      save()
    }
  }, [save])

  const list = query.data
    ? applyWishChanges(query.data, [
        ...(box?.sending ?? []),
        ...(box?.waiting ?? []),
      ])
    : undefined
  return {
    /** Undefined until it's fetched. */
    list,
    error: query.data ? null : query.error,
    /** Whether the API has everything. */
    state: box?.failed
      ? ('failed' as const)
      : box?.waiting.length || box?.sending.length
        ? ('saving' as const)
        : ('saved' as const),
    /** Makes a change, once there's a list to change. */
    update: (change: (list: Wish[]) => WishChange[]) => {
      if (!list) return
      const changes = change(list)
      if (changes.length) useJottingOutbox.getState().add(key, changes)
    },
  }
}
