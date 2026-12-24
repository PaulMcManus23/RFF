import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useFetchAflPlayers, useLeagueCommand } from '@/lib/league/hooks'
import { diffAflList, parseAflList, type ImportRow } from '@/lib/rff/afl-import'
import type { Season } from '@/lib/rff/types'

/** Import dialog: read pasted or uploaded lists, preview the changes, then apply. */
export function useAflImport(season: Season, onDone: () => void) {
  const command = useLeagueCommand((g, rows: ImportRow[]) => g.importPlayers(season.season, rows))
  const fetching = useFetchAflPlayers(season.season)
  const [text, setTyped] = useState('')
  const [fetched, setFetched] = useState<ImportRow[] | null>(null)
  const setText = (next: string) => {
    setFetched(null)
    setTyped(next)
  }
  const parsed = useMemo(() => (fetched ? { rows: fetched, errors: [] } : parseAflList(text)), [fetched, text])
  const diff = useMemo(() => diffAflList(season, parsed.rows), [season, parsed.rows])
  const kept = diff.removed.filter((r) => r.onList)
  const hasRows = parsed.rows.length > 0

  return {
    title: `Import ${season.season} club lists`,
    text,
    setText,
    readFile: async (files: FileList | null) => {
      const file = files?.[0]
      if (file) setText(await file.text())
    },
    fetchFromAfl: async () => {
      try {
        const rows = await fetching.mutateAsync()
        setTyped('')
        setFetched(rows)
        toast.success(`${rows.length} players fetched from the AFL. Check the changes, then import.`)
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Could not fetch the lists.')
      }
    },
    fetching: fetching.isPending,
    readSummary: fetched ? `${fetched.length} players fetched from the AFL, with links to their profiles` : text ? `${parsed.rows.length} players read${parsed.errors.length ? `, ${parsed.errors.length} line${parsed.errors.length === 1 ? '' : 's'} skipped` : ''}` : null,
    stats: hasRows
      ? [
          { label: 'New', value: diff.added.length },
          { label: 'Changed club', value: diff.moved.length },
          { label: 'Removed', value: diff.removed.length - kept.length },
          { label: 'Unchanged', value: diff.unchanged },
        ]
      : [],
    moved:
      hasRows && diff.moved.length
        ? `Changed club: ${diff.moved.slice(0, 6).map((m) => `${m.player} ${m.from}→${m.to}`).join(', ')}${diff.moved.length > 6 ? ` and ${diff.moved.length - 6} more` : ''}`
        : null,
    respelled:
      hasRows && diff.respelled.length
        ? `Spelt differently by the AFL, and keeping our spelling: ${diff.respelled.map((r) => `${r.player} (${r.import})`).join(', ')}`
        : null,
    kept:
      hasRows && kept.length
        ? {
            title: `${kept.length} listed players aren't in the import`,
            detail: `They stay on their coaches' lists: ${kept.slice(0, 5).map((r) => r.player).join(', ')}${kept.length > 5 ? '…' : ''}`,
          }
        : null,
    errors: parsed.errors.map((e) => ({ key: e.line, text: `Line ${e.line}: ${e.reason} — ${e.text}` })),
    claude: {
      prompt: `"Get the ${season.season} AFL senior and rookie lists for all 18 clubs and load them into RFF season ${season.season}. Show me the changes first."`,
      request: `PUT /api/seasons/${season.season}/players?dryRun=true\nx-rff-auth: <admin API token>\n[{ "player": "Nick Daicos", "club": "COL" }, …]`,
    },
    canApply: hasRows && !command.isPending && !fetching.isPending,
    applying: command.isPending,
    applyLabel: hasRows ? `Import ${parsed.rows.length} players` : 'Import players',
    apply: async () => {
      try {
        await command.mutateAsync(parsed.rows)
        toast.success(`${parsed.rows.length} players imported for ${season.season}.`)
        onDone()
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Could not import.')
      }
    },
  }
}
