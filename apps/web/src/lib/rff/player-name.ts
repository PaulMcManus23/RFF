/** Everything after the first name, without middle initials: "De Goey", "Hansen Jr", "Williams" for "Bailey J. Williams". */
export function lastName(name: string): string {
  const [first, ...rest] = name.trim().split(/\s+/)
  return rest.filter((w) => !/^[a-z]\.?$/i.test(w)).join(' ') || first
}

const compare = new Intl.Collator('en-AU', { sensitivity: 'base' }).compare

/** Last name, then the whole name for players who share one. */
export const byLastName = (a: { player: string }, b: { player: string }) =>
  compare(lastName(a.player), lastName(b.player)) || compare(a.player, b.player)
