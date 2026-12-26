/** Sign-in worked, but it isn't linked to a coach: they haven't claimed one yet, or an admin reset it. */
export class NotLinkedError extends Error {
  /** Who they're signed in as. */
  readonly email: string
  constructor(email: string) {
    super(`You're signed in as ${email}, but that isn't linked to a coach yet.`)
    this.name = 'NotLinkedError'
    this.email = email
  }
}
