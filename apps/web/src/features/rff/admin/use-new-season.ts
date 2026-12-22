import { useState } from 'react'
import { toast } from 'sonner'
import { refreshSession } from '@/lib/auth'
import { useLeagueCommand, usePeople } from '@/lib/league/hooks'
import { useShowSeason } from '@/lib/league/season-scope'
import { personNamed } from '@/lib/rff/people'
import type { NewSeasonInput } from '@/lib/rff/season-commands'
import type { Season } from '@/lib/rff/types'

export const NEW_SEASON_STEPS = ['Coaches', 'Rules', 'AFL lists'] as const
export type ListsSource = 'import' | 'claude' | 'copy'

/** The start-a-season wizard. New seasons begin here, not in a spreadsheet. */
export function useNewSeason(season: Season, onDone: () => void) {
  const year = season.season + 1
  const create = useLeagueCommand((g, input: NewSeasonInput) => g.createSeason(season.season, input))
  const showSeason = useShowSeason()
  const [step, setStep] = useState(0)
  const [returning, setReturning] = useState(() => new Set(season.coaches.map((c) => c.id)))
  const [comingBack, setComingBack] = useState<Set<string>>(() => new Set())
  const people = usePeople()
  const [newCoaches, setNewCoaches] = useState<string[]>([])
  const [name, setName] = useState('')
  const [copyRules, setCopyRules] = useState(true)
  const [lists, setLists] = useState<ListsSource>('import')
  // Everyone who has coached before but not last season: they can come back as themselves.
  const former = (people.data ?? [])
    .filter((p) => !season.coaches.some((c) => c.personId === p.personId))
    .sort((a, b) => b.lastSeason - a.lastSeason || a.name.localeCompare(b.name))
  const total = returning.size + comingBack.size + newCoaches.length
  const nameError = (n: string) => {
    const trimmed = n.trim().toLowerCase()
    if (!trimmed) return null
    if (season.coaches.some((c) => c.name.toLowerCase() === trimmed) || newCoaches.some((x) => x.toLowerCase() === trimmed))
      return 'Already on the list.'
    const before = personNamed(n, former)
    return before ? `${before.name} coached in ${before.lastSeason}: tick them under Former coaches.` : null
  }
  const error = nameError(name)
  const { entryFee, sowAmount, changesAllowed, slots } = season.settings
  const last = step === NEW_SEASON_STEPS.length - 1

  const flip = (id: string) => (cur: Set<string>) => {
    const next = new Set(cur)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  }
  const toggle = (id: string) => setReturning(flip(id))

  return {
    title: `Start the ${year} season`,
    intro: `${season.season} stays as it is. The new season starts in setup until you open the draft.`,
    steps: NEW_SEASON_STEPS.map((label, i) => ({ label: `${i + 1}. ${label}`, done: i <= step })),
    step,
    coaches: {
      prompt: `Who's playing in ${year}? Untick anyone sitting out.`,
      returning: season.coaches.map((c) => ({ coach: c, checked: returning.has(c.id), toggle: () => toggle(c.id) })),
      former: former.map((p) => ({
        personId: p.personId,
        name: p.name,
        detail: `Last played ${p.lastSeason}`,
        checked: comingBack.has(p.personId),
        toggle: () => setComingBack(flip(p.personId)),
      })),
      formerLabel: 'Former coaches',
      added: newCoaches.map((n) => ({ name: n, remove: () => setNewCoaches((cur) => cur.filter((x) => x !== n)) })),
      name,
      setName,
      nameError: error,
      canAdd: name.trim().length > 0 && !error,
      add: () => {
        const n = name.trim()
        if (n && !nameError(n)) setNewCoaches([...newCoaches, n])
        setName('')
      },
      count: `${total} coaches. New coaches link their sign-in on the Coaches page.`,
    },
    rules: {
      copy: copyRules,
      setCopy: (v: boolean | 'indeterminate') => setCopyRules(v === true),
      copyLabel: `Copy the ${season.season} rules`,
      copyDetail: `$${entryFee} entry, $${sowAmount} SOW, ${changesAllowed} list changes, ${slots.length}-player teams, top 4 finals. Change anything on Season setup afterwards.`,
      pool: `Prize pool: ${total} × $${entryFee} = $${(total * entryFee).toLocaleString()}, less SOW payouts.`,
    },
    lists: {
      value: lists,
      set: (v: string) => setLists(v as ListsSource),
      options: [
        { value: 'import', title: 'Import a list now', detail: 'Paste or upload "Name, CLUB" lines on the AFL players page.' },
        { value: 'claude', title: 'Have Claude fill it in', detail: 'Ask Claude in a session to fetch the club lists and post them to the RFF API. You review the changes before they apply.' },
        { value: 'copy', title: `Start from the ${season.season} lists`, detail: 'Copies last season\u2019s pool. Update it once the clubs finalise their lists.' },
      ],
    },
    canGoBack: step > 0,
    back: () => setStep((s) => Math.max(0, s - 1)),
    isLast: last,
    canGoNext: !(step === 0 && total < 2),
    next: () => setStep((s) => Math.min(NEW_SEASON_STEPS.length - 1, s + 1)),
    createLabel: `Create ${year}`,
    creating: create.isPending,
    create: async () => {
      try {
        await create.mutateAsync({
          year,
          returningCoachIds: [...returning],
          newCoachNames: newCoaches,
          formerPersonIds: [...comingBack],
          copyRules,
          copyPlayers: lists === 'copy',
        })
        // The sign-in's roles now include the new season; switch to it to set it up.
        await refreshSession()
        showSeason(year)
        toast.success(`${year} season created with ${total} coaches. Next: AFL lists, then the draft order.`)
        onDone()
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Could not create the season.')
      }
    },
  }
}
