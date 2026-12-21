// Display text for domain values, shared by view models.
import type { AuditEntry, SeasonStatus } from './types'

export const statusLabels: Record<SeasonStatus, string> = {
  setup: 'Setting up',
  drafting: 'Drafting',
  'in-season': 'In season',
  finals: 'Finals',
  complete: 'Complete',
}

export const auditLabels: Record<AuditEntry['action'], string> = {
  'list-change': 'List change',
  lineup: 'Team',
  score: 'Scores',
  ruling: 'Ruling',
  settings: 'Settings',
  coaches: 'Coaches',
  players: 'AFL players',
  'round-lock': 'Round lock',
  draft: 'Draft',
  fixture: 'Fixture',
}

export const money = (n: number) => `$${n.toLocaleString()}`
