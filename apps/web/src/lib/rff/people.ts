// Who is who across seasons. Mirrors api/src/Rff.Domain/Commands/LeaguePeople.cs.
// Coach and person ids are made from names ("alex") but never change when a coach is renamed, so a
// new coach's id is checked against every id the league has used.
import { CommandError } from './command'
import type { Season } from './types'

/**
 * Someone who has coached in the league, as of the latest season they played: their name then, and
 * the coach id they had. A former coach who comes back rejoins as the same person.
 */
export type LeaguePerson = { personId: string; name: string; coachId: string; lastSeason: number }

/** Everyone who has coached in any of `seasons`, by their latest season. */
export function leaguePeople(seasons: Season[]): LeaguePerson[] {
  const latest = new Map<string, LeaguePerson>()
  for (const s of seasons)
    for (const c of s.coaches) {
      const known = latest.get(c.personId)
      if (!known || s.season > known.lastSeason)
        latest.set(c.personId, { personId: c.personId, name: c.name, coachId: c.id, lastSeason: s.season })
    }
  return [...latest.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

/** "Jo Smith" → "jo-smith". Only letters and digits survive, so the API makes the same id. */
export function idFor(name: string): string {
  const id = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return id || 'coach'
}

/** An id for `name` that none of `taken` has: "alex", else "alex-2", "alex-3"... */
export function uniqueId(name: string, taken: Set<string>): string {
  let id = idFor(name)
  for (let n = 2; taken.has(id); n++) id = `${idFor(name)}-${n}`
  return id
}

/** Every coach and person id a season or the league has used: none can go to someone new. */
export const takenIds = (season: Season, people: LeaguePerson[]) =>
  new Set([...season.coaches.flatMap((c) => [c.id, c.personId]), ...people.flatMap((p) => [p.personId, p.coachId])])

/** The league member who already has `name`, if any. */
export const personNamed = (name: string, people: LeaguePerson[]) =>
  people.find((p) => p.name.toLowerCase() === name.trim().toLowerCase())

/** A name is one person's: the honour roll and records keep names as text. */
export function requireNewName(name: string, people: LeaguePerson[]) {
  const person = personNamed(name, people)
  if (person)
    throw new CommandError(`${person.name} has coached before (${person.lastSeason}): add them as a former coach, or use another name.`)
}
