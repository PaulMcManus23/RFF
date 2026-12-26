// What every season command returns, and the error it throws when the input breaks a rule.
// Its own module so rule modules can share it without importing each other.
import type { AuditEntry, Season } from './types'

export type CommandResult = { season: Season; action: AuditEntry['action']; detail: string }

export class CommandError extends Error {}

/**
 * Someone else changed the same thing since the caller saw it. Nothing is saved: they're told what it
 * is now, and saving again goes over it knowingly.
 */
export class ChangedError extends CommandError {}
