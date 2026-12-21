import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useLeagueCommand } from '@/lib/league/hooks'
import {
  activeList,
  availablePlayers,
  changesLeft,
  nextRound,
  playerKey,
  type ListChange,
  type PoolPlayer,
} from '@/lib/rff/list-rules'
import type { Season } from '@/lib/rff/types'

type Args = {
  season: Season
  coachId: string
  /** Pick label of the player going out, when started from the coach's list. */
  out?: string
  /** Player coming in, when started from the available players. */
  incoming?: PoolPlayer
  isAdmin: boolean
  /** Called after the change is saved (closes the dialog). */
  onDone: () => void
}

const surname = (name: string) => name.split(' ').slice(-1)[0]

/** The delist-and-replace form: choices, validation and the submit. */
export function useListChange({ season, coachId, out, incoming, isAdmin, onDone }: Args) {
  const command = useLeagueCommand((g, change: ListChange) => g.changeList(season.season, change))
  const regular = season.rounds.filter((r) => r.stage === 'regular').map((r) => r.round)
  const lastRound = regular.length ? Math.max(...regular) : 1
  const firstRound = Math.min(nextRound(season), lastRound)

  const [outPick, setOutPick] = useState(out ?? '')
  const [inKey, setInKey] = useState(incoming ? playerKey(incoming) : '')
  const [fromRound, setFromRound] = useState(firstRound)
  const [override, setOverride] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const outOptions = activeList(season.lists[coachId] ?? [])
  const pool = useMemo(() => availablePlayers(season), [season])
  const outgoing = outOptions.find((p) => p.pick === outPick)
  const replacement = pool.find((p) => playerKey(p) === inKey)
  const left = changesLeft(season, coachId)
  const limitHit = left === 0
  const blocked = limitHit && !(isAdmin && override)

  /** Resolves true when the change went through. */
  const submit = async () => {
    if (!outgoing || !replacement || blocked) return false
    setError(null)
    try {
      await command.mutateAsync({ coachId, outPick, incoming: replacement, fromRound, override: isAdmin && override })
      toast.success(`${outgoing.player} delisted. ${replacement.player} is on the list from round ${fromRound}.`)
      onDone()
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not make the change.')
      return false
    }
  }

  return {
    summary: `${season.coaches.find((c) => c.id === coachId)?.name ?? ''} has ${left} of ${season.settings.changesAllowed} changes left. A delisted player is out for the season: nobody can pick them up.`,
    limitMessage: `All ${season.settings.changesAllowed} changes have been used this season.`,
    coachName: season.coaches.find((c) => c.id === coachId)?.name ?? '',
    allowed: season.settings.changesAllowed,
    left,
    limitHit,
    canOverride: isAdmin,
    outFixed: !!out,
    incomingFixed: incoming ?? null,
    outOptions,
    pool: pool.map((p) => ({ ...p, key: playerKey(p), search: `${p.player} ${p.club}` })),
    poolPlaceholder: `Search ${pool.length} available players`,
    rounds: Array.from({ length: lastRound - firstRound + 1 }, (_, i) => firstRound + i).map((r) => ({ value: String(r), label: `Round ${r}` })),
    outPick,
    setOutPick,
    inKey,
    setInKey,
    fromRound: String(fromRound),
    setFromRound: (round: string) => setFromRound(Number(round)),
    override,
    setOverride: (checked: boolean | 'indeterminate') => setOverride(checked === true),
    canSubmit: !!outgoing && !!replacement && !blocked && !command.isPending,
    submitLabel: outgoing && replacement ? `Swap ${surname(outgoing.player)} for ${surname(replacement.player)}` : 'Make the change',
    submitting: command.isPending,
    error,
    submit,
  }
}
