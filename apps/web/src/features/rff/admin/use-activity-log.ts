import { useState } from 'react'
import { useSeason } from '@/lib/league/hooks'
import { auditLabels } from '@/lib/rff/labels'

const when = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/** Activity log: the season's audit entries, newest first, filterable by type. */
export function useActivityLog() {
  const query = useSeason()
  const [type, setType] = useState('all')
  const season = query.data
  if (!season) return { ready: false as const, isLoading: query.isLoading, error: query.error }

  const rows = season.audit
    .filter((a) => type === 'all' || a.action === type)
    .map((a, i) => ({ key: `${a.at}-${i}`, when: when.format(new Date(a.at)), by: a.by, type: auditLabels[a.action], detail: a.detail }))
  return {
    ready: true as const,
    type,
    setType,
    types: [{ value: 'all', label: 'Everything' }, ...Object.entries(auditLabels).map(([value, label]) => ({ value, label }))],
    rows,
    empty: rows.length === 0,
  }
}
