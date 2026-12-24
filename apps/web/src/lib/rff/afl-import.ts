// AFL club lists for a season: parse what an admin pastes (or what Claude posts to the API),
// then diff it against the season's pool before anything is applied. Mirrors the API's
// PUT /api/seasons/{year}/players?dryRun=true.
import { playerKey, takenPlayers } from './list-rules'
import type { CommandResult } from './command'
import type { PoolPlayer, Season } from './types'

export const CLUBS: Record<string, string> = {
  ADE: 'Adelaide', BRI: 'Brisbane', CAR: 'Carlton', COL: 'Collingwood', ESS: 'Essendon',
  FRE: 'Fremantle', GEE: 'Geelong', GCS: 'Gold Coast', GWS: 'GWS Giants', HAW: 'Hawthorn',
  MEL: 'Melbourne', NTH: 'North Melbourne', PTA: 'Port Adelaide', RIC: 'Richmond',
  STK: 'St Kilda', SYD: 'Sydney', WCE: 'West Coast', WBD: 'Western Bulldogs',
}

// Common spellings people paste, mapped to the league's three-letter codes.
const ALIASES: Record<string, string> = {
  BLUES: 'CAR', MAGPIES: 'COL', PIES: 'COL', BOMBERS: 'ESS', DOCKERS: 'FRE', CATS: 'GEE', HAWKS: 'HAW', DEES: 'MEL', DEMONS: 'MEL', KANGAS: 'NTH', POWER: 'PTA', TIGERS: 'RIC', SAINTS: 'STK',
  ADELAIDE: 'ADE', CROWS: 'ADE', BRISBANE: 'BRI', 'BRISBANE LIONS': 'BRI', LIONS: 'BRI', BL: 'BRI', CARLTON: 'CAR',
  COLLINGWOOD: 'COL', ESSENDON: 'ESS', FREMANTLE: 'FRE', GEELONG: 'GEE', 'GOLD COAST': 'GCS',
  GCFC: 'GCS', SUNS: 'GCS', GC: 'GCS', GWS: 'GWS', GIANTS: 'GWS', 'GWS GIANTS': 'GWS', 'GREATER WESTERN SYDNEY': 'GWS', HAWTHORN: 'HAW',
  MELBOURNE: 'MEL', 'NORTH MELBOURNE': 'NTH', NORTH: 'NTH', NM: 'NTH', NMFC: 'NTH', KANGAROOS: 'NTH',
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

// Players are matched on name and club, ignoring case: two players can share a name at different clubs.
const importKey = (player: string, club: string | null) => `${player.toLowerCase()}|${club ?? ''}`

/** Club, surname and first initial: what two spellings of a name share. */
function spellingKey({ player, club }: PoolPlayer): string | null {
  const words = player.toLowerCase().split(' ').map((w) => w.replace(/[^a-z]/g, '')).filter(Boolean)
  return words.length < 2 ? null : `${words[0][0]}|${words[words.length - 1]}|${club ?? ''}`
}

/** One imported player. Lists fetched from the AFL come with its ids; pasted ones don't. */
export type ImportRow = { player: string; club: string; aflId?: number }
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
    const k = importKey(player, code)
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
  /** The same player under another spelling. The league's spelling stays. */
  respelled: { player: string; import: string }[]
}

function groupBy<T>(items: T[], key: (item: T) => string | null) {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const k = key(item)
    if (k !== null) groups.set(k, [...(groups.get(k) ?? []), item])
  }
  return groups
}

/**
 * Finds who each row is in the season's pool, surest way first:
 *  1. the same name (ignoring case) and club: two players can share a name at different clubs
 *  2. the same AFL id
 *  3. a trade: the name is left unmatched exactly once on each side
 *  4. another spelling (Cam, Cameron), when every row has an AFL id: the club, surname and first
 *     initial are left exactly once on each side
 * Players with different AFL ids are never the same. A row nobody matches is new.
 */
function matchPool(season: Season, rows: ImportRow[]) {
  const current = new Map<ImportRow, PoolPlayer>()
  let pool = season.players
  const pair = (key: (p: PoolPlayer) => string | null) => {
    const free = groupBy(pool, key)
    for (const [k, open] of groupBy(rows.filter((r) => !current.has(r)), key)) {
      const found = free.get(k)
      if (open.length !== 1 || found?.length !== 1) continue
      const [row] = open
      const [match] = found
      if (match.aflId === undefined || row.aflId === undefined || match.aflId === row.aflId) current.set(row, match)
    }
    const matched = new Set(current.values())
    pool = pool.filter((p) => !matched.has(p))
  }
  pair((p) => importKey(p.player, p.club))
  pair((p) => (p.aflId === undefined ? null : String(p.aflId)))
  pair((p) => p.player.toLowerCase())
  // Only the AFL's own list is sure to be complete enough to read a new spelling as the same player.
  if (rows.every((r) => r.aflId !== undefined)) pair(spellingKey)
  return { matches: rows.map((row) => ({ row, current: current.get(row) })), left: pool }
}

/** What importing the rows would change (see matchPool for who is who). */
export function diffAflList(season: Season, rows: ImportRow[]): ImportDiff {
  const { matches, left } = matchPool(season, rows)
  const taken = takenPlayers(season)
  const diff: ImportDiff = { added: [], moved: [], removed: [], unchanged: 0, respelled: [] }
  for (const { row, current } of matches) {
    if (!current) {
      diff.added.push(row)
      continue
    }
    if (current.player.toLowerCase() !== row.player.toLowerCase()) diff.respelled.push({ player: current.player, import: row.player })
    if (current.club === row.club) diff.unchanged++
    else diff.moved.push({ player: current.player, from: current.club, to: row.club })
  }
  diff.removed = left.map((p) => ({ player: p.player, club: p.club, onList: taken.has(playerKey(p)) }))
  return diff
}

/** Applies an import: new pool = import rows, plus listed players missing from it (kept). */
export function importPlayers(season: Season, rows: ImportRow[]): CommandResult {
  const diff = diffAflList(season, rows)
  const { matches, left } = matchPool(season, rows)
  const taken = takenPlayers(season)
  // The league's spelling stays, because lists and teams go by it.
  const pool = matches.map(({ row, current }): PoolPlayer => {
    if (!current) return row
    const aflId = row.aflId ?? current.aflId
    return { player: current.player, club: row.club, ...(aflId === undefined ? {} : { aflId }) }
  })
  const kept = left.filter((p) => taken.has(playerKey(p)))
  const linked = matches.filter(({ row, current }) => row.aflId !== undefined && current?.aflId === undefined).length
  const moved = new Map(diff.moved.map((m) => [importKey(m.player, m.from), m.to]))
  const relist = (list: Season['lists'][string]) =>
    list.map((e) => {
      const to = moved.get(importKey(e.player, e.club))
      return to ? { ...e, club: to } : e
    })
  return {
    season: {
      ...season,
      players: [...pool, ...kept],
      lists: Object.fromEntries(Object.entries(season.lists).map(([id, list]) => [id, relist(list)])),
    },
    action: 'players',
    detail: `AFL lists imported: ${diff.added.length} new, ${diff.moved.length} changed club, ${diff.removed.length - kept.length} removed${linked ? `, ${linked} linked to their AFL profile` : ''}`,
  }
}
