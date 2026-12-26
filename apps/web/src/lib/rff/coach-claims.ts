// Which coaches someone new can claim as themselves, and linking (or resetting) their sign-in.
// The same rules as CoachClaims.cs.
import { CommandError, type CommandResult } from './command'
import type { Season } from './types'

/** A coach nobody signs in as yet, in the season to claim them in. */
export type UnclaimedCoach = { year: number; coachId: string; name: string }

/**
 * Everyone without a sign-in who coaches in the latest season, or in one that isn't over. A sign-in is
 * the person's in every season, so being an admin in any season keeps them off the list: anyone with
 * a Microsoft account can claim, so an admin links other admins.
 */
export function unclaimedCoaches(seasons: Season[]): UnclaimedCoach[] {
  const latest = Math.max(...seasons.map((s) => s.season))
  const closed = new Set(seasons.flatMap((s) => s.coaches).filter((c) => c.email || c.isAdmin).map((c) => c.personId))
  const open = new Map<string, UnclaimedCoach>()
  for (const s of [...seasons].sort((a, b) => a.season - b.season)) {
    if (s.season !== latest && s.status === 'complete') continue
    for (const c of s.coaches) if (!closed.has(c.personId)) open.set(c.personId, { year: s.season, coachId: c.id, name: c.name })
  }
  return [...open.values()].sort((a, b) => a.name.localeCompare(b.name))
}

const coachOf = (season: Season, coachId: string) => {
  const coach = season.coaches.find((c) => c.id === coachId)
  if (!coach) throw new CommandError('No such coach this season.')
  return coach
}

/** Someone who has signed in says which coach they are, which links their sign-in to that coach. */
export function claimCoach(season: Season, coachId: string, email: string): CommandResult {
  const coach = coachOf(season, coachId)
  if (coach.email) throw new CommandError(`${coach.name} is already linked to a sign-in. If that's you, ask an admin to reset it.`)
  if (coach.isAdmin) throw new CommandError(`${coach.name} is an admin, so an admin has to link their sign-in.`)
  return {
    season: { ...season, coaches: season.coaches.map((c) => (c === coach ? { ...c, email } : c)) },
    action: 'coaches',
    detail: `${coach.name} signed in and claimed their coach`,
  }
}

/** Takes a coach's sign-in off them, so they (or whoever it should have been) can claim the coach again. */
export function resetSignIn(season: Season, coachId: string): CommandResult {
  const coach = coachOf(season, coachId)
  if (!coach.email) throw new CommandError(`${coach.name} has no sign-in to reset.`)
  return {
    season: { ...season, coaches: season.coaches.map((c) => (c === coach ? { ...c, email: undefined } : c)) },
    action: 'coaches',
    detail: `${coach.name}'s sign-in reset`,
  }
}
