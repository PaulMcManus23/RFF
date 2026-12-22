import { isFinal, ladder, resultOf, scoreOfTheWeek } from './compute'
import { qualifiers } from './finals'
import type { Season } from './types'

/*
 * Plain text to paste into the league's chat. WhatsApp shows *text* bold and a block between
 * ``` lines in a fixed-width font, which keeps the ladder's columns lined up.
 */

const fence = '```'
const fmt = (n: number) => n.toLocaleString('en-AU')
const nameOf = (season: Season, id: string) => season.coaches.find((c) => c.id === id)?.name ?? id

/** The ladder: position, coach, points, win–loss–draw and points for, with a line under the last finals place. */
export function ladderText(season: Season): string {
  const rows = ladder(season)
  const regular = season.rounds.filter((r) => r.stage === 'regular')
  const played = regular.filter((r) => r.matches.some((m) => resultOf(season, m).complete))
  const after = played.length ? `after round ${played[played.length - 1].round}` : 'before round 1'
  const finalists = qualifiers[season.settings.finalsFormat] ?? 4

  const cells = rows.map((r, i) => [
    String(i + 1),
    r.coach.name,
    String(r.ladderPoints),
    `${r.won}-${r.lost}-${r.drawn}`,
    fmt(r.pointsFor),
  ])
  const table = [['#', 'Coach', 'Pts', 'W-L-D', 'For'], ...cells]
  const widths = table[0].map((_, c) => Math.max(...table.map((row) => row[c].length)))
  // Numbers line up on the right, names on the left.
  const line = (row: string[]) =>
    row.map((cell, c) => (c === 1 || c === 3 ? cell.padEnd(widths[c]) : cell.padStart(widths[c]))).join(' ').trimEnd()
  const width = line(table[0]).length
  const body = table.flatMap((row, i) => (i === finalists && i < table.length - 1 ? [line(row), '-'.repeat(width)] : [line(row)]))

  return [`*RFF ${season.season} ladder* ${after}`, fence, ...body, fence, `Top ${finalists} make the finals.`].join('\n')
}

/** A round's results, a line a game: "Alex 245 def Gus 210", draws, byes and games still to play. */
export function roundText(season: Season, round: number): string {
  const r = season.rounds.find((x) => x.round === round)
  if (!r) return ''
  const scoring = season.settings.teamScoring
  // Until the round is locked, 0 means no score yet; once it's locked, 0 is the score.
  const score = (n: number) => (n > 0 || isFinal(season, r) ? fmt(n) : '–')
  const games = r.matches.map((m) => {
    const x = resultOf(season, m)
    const home = `${nameOf(season, m.home)} ${score(x.homeTotal)}`
    if (m.away === null) return `${home} (bye)`
    const away = `${nameOf(season, m.away)} ${score(x.awayTotal)}`
    if (x.draw) return `${home} drew with ${away}`
    if (x.winner) return x.winner === m.home ? `${home} def ${away}` : `${away} def ${home}`
    return `${home} v ${away}`
  })
  const sow = r.stage === 'regular' ? scoreOfTheWeek(r, scoring, isFinal(season, r)) : []
  return [
    `*${r.name}* · RFF ${season.season}`,
    ...games,
    ...(sow.length ? [`Score of the week: ${sow.map((s) => nameOf(season, s.coach)).join(' & ')} ${fmt(sow[0].score)}`] : []),
  ].join('\n')
}
