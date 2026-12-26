import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import type { Visit } from '@/lib/league/gateway'
import { useLeagueCommand, usePeople, useSeason, useVisits } from '@/lib/league/hooks'
import { useNow } from '@/lib/league/use-now'
import { personNamed } from '@/lib/rff/people'
import type { CoachPatch, NewCoach } from '@/lib/rff/season-commands'
import type { Coach } from '@/lib/rff/types'
import { whenLabel } from '../format'

/** Fisher–Yates; injectable so tests can fix the order. */
export function shuffle<T>(items: T[], random = Math.random): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const report = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Something went wrong.')

/** "Last seen today, 2:10 pm · 14 visits". */
const seenLabel = (v: Visit, now: Date) => `Last seen ${whenLabel(v.lastSeen, now)} · ${v.visits} visit${v.visits === 1 ? '' : 's'}`

/** Coaches admin: the season's coaches, sign-in links, paid/admin flags and draft order. */
export function useCoachesAdmin({ random = Math.random }: { random?: () => number } = {}) {
  const query = useSeason()
  const visits = useVisits(query.data?.season)
  const now = useNow()
  const [linking, setLinking] = useState<Coach | null>(null)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<Coach | null>(null)
  const [renaming, setRenaming] = useState<Coach | null>(null)
  const [resetting, setResetting] = useState<Coach | null>(null)
  const queryClient = useQueryClient()
  const patch = useLeagueCommand((g, a: { year: number; id: string; patch: CoachPatch }) => g.updateCoach(a.year, a.id, a.patch))
  const order = useLeagueCommand((g, a: { year: number; ids: string[]; was: string[] }) => g.setDraftOrder(a.year, a.ids, a.was))
  const draw = useLeagueCommand((g, a: { year: number; ids: string[]; was: string[] }) => g.setDraftOrder(a.year, a.ids, a.was))
  const people = usePeople()
  const add = useLeagueCommand((g, a: { year: number; coach: NewCoach }) => g.addCoach(a.year, a.coach))
  const rename = useLeagueCommand((g, a: { year: number; id: string; name: string }) => g.renameCoach(a.year, a.id, a.name))
  const remove = useLeagueCommand((g, a: { year: number; id: string }) => g.removeCoach(a.year, a.id))
  const reset = useLeagueCommand((g, a: { year: number; id: string }) => g.resetSignIn(a.year, a.id))
  const season = query.data
  if (!season) return { ready: false as const, isLoading: query.isLoading, error: query.error }

  const year = season.season
  const coaches = [...season.coaches].sort((a, b) => a.draftPosition - b.draftPosition)
  /** The order on the page: a change to it is refused if someone else has changed it since. */
  const was = coaches.map((c) => c.id)
  const inSetup = season.status === 'setup'
  const former = (people.data ?? [])
    .filter((p) => !season.coaches.some((c) => c.personId === p.personId))
    .sort((a, b) => b.lastSeason - a.lastSeason || a.name.localeCompare(b.name))
  const rejoining = add.variables && 'personId' in add.variables.coach ? add.variables.coach.personId : null
  /** Runs a save, says so when it's done (or what went wrong), and answers whether it worked. */
  const saved = async (work: Promise<unknown>, done: string) => {
    try {
      await work
      toast.success(done)
      return true
    } catch (e) {
      report(e)
      return false
    }
  }
  const update = (c: Coach, p: CoachPatch, done: string) => saved(patch.mutateAsync({ year, id: c.id, patch: p }), done)
  const updating = (c: Coach) => patch.isPending && patch.variables?.id === c.id
  // Nothing until the visits arrive, so nobody is wrongly "not seen yet".
  const seen = (c: Coach) => {
    if (!visits.data) return null
    const visit = visits.data.coaches.find((v) => v.coachId === c.id)
    return visit ? seenLabel(visit, now) : c.email ? 'Not seen yet' : null
  }
  /** A sign-in is the person's in every season, and its visits move with it. */
  const signInChanged = () => {
    void visits.refresh()
    void queryClient.invalidateQueries({ queryKey: ['season'] })
  }
  /** Another coach in this season goes by `name` (`except` is the one being renamed). */
  const nameTaken = (name: string, except?: string) =>
    coaches.some((c) => c.id !== except && c.name.toLowerCase() === name.trim().toLowerCase())
  const swap = (i: number, j: number) => {
    const ids = [...was]
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    return saved(order.mutateAsync({ year, ids, was }), `${coaches[i].name} moved to pick ${j + 1}.`)
  }

  return {
    ready: true as const,
    description: `${coaches.length} coaches in ${year}. Coaches belong to a season; their history follows them.`,
    lockedHint: inSetup ? undefined : 'Only before the draft',
    inSetup,
    setupNote: `Add or remove coaches and draw the draft order while ${year} is in setup. Once the draft opens the line-up is fixed.`,
    removeLabel: `Remove from ${year}`,
    rows: coaches.map((c, i) => ({
      coach: c,
      seen: seen(c),
      owed: c.owed ? `$${c.owed}` : null,
      togglePaid: (v: boolean) => update(c, { paid: v }, v ? `${c.name} has paid.` : `${c.name} is marked as not paid.`),
      toggleAdmin: (v: boolean) => update(c, { isAdmin: v }, v ? `${c.name} is now an admin.` : `${c.name} is no longer an admin.`),
      /** A change to this coach is being saved. */
      updating: updating(c),
      link: () => setLinking(c),
      linkLabel: c.email ? 'Change sign-in' : 'Link sign-in',
      canReset: !!c.email,
      reset: () => setResetting(c),
      canMoveUp: inSetup && i > 0,
      canMoveDown: inSetup && i < coaches.length - 1,
      moveUp: () => swap(i, i - 1),
      moveDown: () => swap(i, i + 1),
      remove: () => setRemoving(c),
      rename: () => setRenaming(c),
    })),
    /** Sign-ins that aren't linked to a coach: perhaps a coach using another email. */
    unlinked: (visits.data?.unlinked ?? []).map((v) => ({ email: v.email, seen: seenLabel(v, now) })),
    drawOrder: () => saved(draw.mutateAsync({ year, ids: shuffle(was, random), was }), 'Draft order drawn.'),
    drawing: draw.isPending,
    linkDialog: {
      coach: linking,
      close: () => setLinking(null),
      saving: patch.isPending,
      save: async (email: string) => {
        if (!linking || !(await update(linking, { email }, `${linking.name}'s sign-in is linked.`))) return
        signInChanged()
        setLinking(null)
      },
    },
    renameDialog: {
      coach: renaming,
      close: () => setRenaming(null),
      description: "Their name changes in every season they've played, and on the honour roll and records.",
      error: (name: string) => (renaming && nameTaken(name, renaming.id) ? `Already a coach in ${year}.` : null),
      canSave: (name: string) =>
        !!renaming && name.trim().length > 0 && name.trim() !== renaming.name && !nameTaken(name, renaming.id),
      saving: rename.isPending,
      save: async (name: string) => {
        if (!renaming) return
        if (await saved(rename.mutateAsync({ year, id: renaming.id, name }), `${renaming.name} is now ${name.trim()}, in every season.`)) {
          setRenaming(null)
          // Other seasons changed too.
          void queryClient.invalidateQueries({ queryKey: ['season'] })
        }
      },
    },
    resetDialog: {
      open: resetting !== null,
      close: () => setResetting(null),
      title: resetting ? `Reset ${resetting.name}'s sign-in?` : '',
      confirmText: 'Reset sign-in',
      description: resetting
        ? [
            `${resetting.email} won't open the league any more, unless they claim a coach again.`,
            resetting.isAdmin
              ? `${resetting.name} is an admin, so nobody can claim them: link their new sign-in here.`
              : `Anyone who signs in can then claim ${resetting.name}. If you know their email, use Change sign-in instead.`,
          ].join(' ')
        : '',
      saving: reset.isPending,
      confirm: async () => {
        if (!resetting || !(await saved(reset.mutateAsync({ year, id: resetting.id }), `${resetting.name}'s sign-in is reset.`))) return
        signInChanged()
        setResetting(null)
      },
    },
    removeDialog: {
      open: removing !== null,
      close: () => setRemoving(null),
      title: removing ? `Remove ${removing.name} from ${year}?` : '',
      confirmText: 'Remove coach',
      description: removing
        ? [
            `${removing.name} comes out of the ${year} season, and the coaches after them move up the draft order.`,
            season.rounds.length ? 'The fixture includes them, so it is cleared and needs making again.' : null,
            'Their history in other seasons stays.',
          ]
            .filter(Boolean)
            .join(' ')
        : '',
      saving: remove.isPending,
      confirm: async () => {
        if (!removing) return
        const done = `${removing.name} removed from ${year}.${season.rounds.length ? ' Make the fixture again.' : ''}`
        if (await saved(remove.mutateAsync({ year, id: removing.id }), done)) setRemoving(null)
      },
    },
    addDialog: {
      open: adding,
      openDialog: () => setAdding(true),
      close: () => setAdding(false),
      year,
      /** Why a new coach can't have this name: someone in the season, or a former coach, has it. */
      nameError: (name: string) => {
        if (nameTaken(name)) return 'Already in this season.'
        const before = personNamed(name, former)
        return before ? `${before.name} coached in ${before.lastSeason}: add them back from Former coaches.` : null
      },
      saving: add.isPending,
      addingNew: add.isPending && rejoining === null,
      save: async (name: string) => {
        if (await saved(add.mutateAsync({ year, coach: { name } }), `${name.trim()} added to ${year}.`)) setAdding(false)
      },
      /** People who have coached before but aren't in this season, latest first. */
      former: former.map((p) => ({
        personId: p.personId,
        name: p.name,
        detail: `Last played ${p.lastSeason}`,
        adding: add.isPending && rejoining === p.personId,
        add: async () => {
          if (await saved(add.mutateAsync({ year, coach: { personId: p.personId } }), `${p.name} is back for ${year}.`)) setAdding(false)
        },
      })),
    },
  }
}

export type CoachesAdminVm = Extract<ReturnType<typeof useCoachesAdmin>, { ready: true }>

/** Small form state for the two coach dialogs. */
export function useTextField(validate: (v: string) => string | null, initial = '') {
  const [value, setValue] = useState(initial)
  const error = value ? validate(value) : null
  return { value, setValue, error, valid: value.trim().length > 0 && !error, reset: () => setValue('') }
}

export const emailError = (v: string) => (/^\S+@\S+\.\S+$/.test(v) ? null : 'Enter an email address.')
