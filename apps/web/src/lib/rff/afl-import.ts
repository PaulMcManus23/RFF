// AFL club lists for a season: parse what an admin pastes (or what Claude posts to the API),
// then diff it against the season's pool before anything is applied. Mirrors the API's
// PUT /api/seasons/{year}/players?dryRun=true.
import { playerKey, takenPlayers } from './list-rules'
import type { CommandResult } from './command'
import type { Season } from './types'

export const CLUBS: Record<string, string> = {
  ADE: 'Adelaide', BRI: 'Brisbane', CAR: 'Carlton', COL: 'Collingwood', ESS: 'Essendon',
  FRE: 'Fremantle', GEE: 'Geelong', GCS: 'Gold Coast', GWS: 'GWS Giants', HAW: 'Hawthorn',
  MEL: 'Melbourne', NTH: 'North Melbourne', PTA: 'Port Adelaide', RIC: 'Richmond',
  STK: 'St Kilda', SYD: 'Sydney', WCE: 'West Coast', WBD: 'Western Bulldogs',
}

// Common spellings people paste, mapped to the league's three-letter codes.
const ALIASES: Record<string, string> = {
  ADELAIDE: 'ADE', CROWS: 'ADE', BRISBANE: 'BRI', 'BRISBANE LIONS': 'BRI', LIONS: 'BRI', BL: 'BRI', CARLTON: 'CAR',
  COLLINGWOOD: 'COL', ESSENDON: 'ESS', FREMANTLE: 'FRE', GEELONG: 'GEE', 'GOLD COAST': 'GCS',
  GCFC: 'GCS', SUNS: 'GCS', GC: 'GCS', GWS: 'GWS', GIANTS: 'GWS', 'GWS GIANTS': 'GWS', 'GREATER WESTERN SYDNEY': 'GWS', HAWTHORN: 'HAW',
  MELBOURNE: 'MEL', 'NORTH MELBOURNE': 'NTH', NORTH: 'NTH', NM: 'NTH', KANGAROOS: 'NTH',
  'PORT ADELAIDE': 'PTA', PORT: 'PTA', PA: 'PTA', RICHMOND: 'RIC', 'ST KILDA': 'STK', STKILDA: 'STK',
  SYDNEY: 'SYD', SWANS: 'SYD', 'WEST COAST': 'WCE', EAGLES: 'WCE', 'WESTERN BULLDOGS': 'WBD',
  BULLDOGS: 'WBD', WB: 'WBD', FOOTSCRAY: 'WBD',
  // Short names (the 2024 workbook).
  ADEL: 'ADE', BRIS: 'BRI', CARL: 'CAR', COLL: 'COL', FREO: 'FRE', GEEL: 'GEE', MELB: 'MEL', RICH: 'RIC',
}

export function clubCode(raw: string): string | null {
  const s = raw.trim().toUpperCase().replace(/\./g, '')
  if (CLUBS[s]) return s
  return ALIASES[s] ?? null
}

export type ImportRow = { player: string; club: string }
export type ParseResult = { rows: ImportRow[]; errors: { line: number; text: string; reason: string }[] }

/**
 * Accepts one player per line as `Name, CLUB`, `Name (CLUB)` (the old spreadsheet style),
 * tab-separated, or CSV with a `player,club` header. Clubs may be codes or names.
 */
export function parseAflList(text: string): ParseResult {
  const rows: ImportRow[] = []
  const errors: ParseResult['errors'] = []
  const seen = new Set<string>()
  text.split(/\r?\n/).forEach((rawLine, i) => {
    const line = rawLine.trim()
    if (!line || /^player\s*[,\t]\s*club/i.test(line)) return
    let name: string | undefined
    let club: string | undefined
    const paren = line.match(/^(.+?)\s*\(([^)]+)\)\s*$/)
    if (paren) [, name, club] = paren
    else {
      const parts = line.split(/\t|,/).map((p) => p.trim().replace(/^"|"$/g, ''))
      if (parts.length >= 2) [name, club] = parts
    }
    if (!name || !club) return errors.push({ line: i + 1, text: line, reason: 'Expected "Name, CLUB"' })
    const code = clubCode(club)
    if (!code) return errors.push({ line: i + 1, text: line, reason: `Unknown club "${club}"` })
    const player = name.replace(/\s+/g, ' ').trim()
    const k = player.toLowerCase()
    if (seen.has(k)) return errors.push({ line: i + 1, text: line, reason: 'Listed twice' })
    seen.add(k)
    rows.push({ player, club: code })
  })
  return { rows, errors }
}

export type ImportDiff = {
  added: ImportRow[]
  /** Same player, new club (traded). List spots keep the player. */
  moved: { player: string; from: string | null; to: string }[]
  /** In the pool but not in the import. Players on a coach's list stay and are flagged. */
  removed: { player: string; club: string | null; onList: boolean }[]
  unchanged: number
}

/** Matches players by name (case-insensitive): the AFL lists have no shared ids with old data. */
export function diffAflList(season: Season, rows: ImportRow[]): ImportDiff {
  const pool = new Map(season.players.map((p) => [p.player.toLowerCase(), p]))
  const incoming = new Map(rows.map((r) => [r.player.toLowerCase(), r]))
  const taken = takenPlayers(season)
  const diff: ImportDiff = { added: [], moved: [], removed: [], unchanged: 0 }
  for (const r of rows) {
    const cur = pool.get(r.player.toLowerCase())
    if (!cur) diff.added.push(r)
    else if (cur.club !== r.club) diff.moved.push({ player: cur.player, from: cur.club, to: r.club })
    else diff.unchanged++
  }
  for (const p of season.players)
    if (!incoming.has(p.player.toLowerCase()))
      diff.removed.push({ player: p.player, club: p.club, onList: taken.has(playerKey(p)) })
  return diff
}

/** Applies an import: new pool = import rows, plus listed players missing from it (kept). */
export function importPlayers(season: Season, rows: ImportRow[]): CommandResult {
  const diff = diffAflList(season, rows)
  const moved = new Map(diff.moved.map((m) => [m.player.toLowerCase(), m.to]))
  const kept = diff.removed.filter((r) => r.onList).map((r) => ({ player: r.player, club: r.club ?? '' }))
  const relist = (list: Season['lists'][string]) =>
    list.map((e) => (moved.has(e.player.toLowerCase()) ? { ...e, club: moved.get(e.player.toLowerCase())! } : e))
  return {
    season: {
      ...season,
      players: [...rows, ...kept],
      lists: Object.fromEntries(Object.entries(season.lists).map(([id, list]) => [id, relist(list)])),
    },
    action: 'players',
    detail: `AFL lists imported: ${diff.added.length} new, ${diff.moved.length} changed club, ${diff.removed.length - kept.length} removed`,
  }
}
