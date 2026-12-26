// Two people working from the same page: each change goes onto the season as it is now, and a change
// to something someone else has changed since is refused, saying what it is now. Same as C# Merges.cs.
import { ChangedError } from './command'
import { playerKey } from './list-rules'
import type { ScoreEdit, SettingsSeen } from './season-commands'
import { sameWorth, STATS } from './stat-scoring'
import type { Round, Season, SeasonSettings, StatLine } from './types'

const clash = (what: string[]) => new ChangedError(`Someone else changed this while you had it open: ${what.join(', ')}. Save again to use yours.`)

/** What to call each setting. Naming them all here is also what makes sure each one is merged. */
const settingNames: Record<keyof SeasonSettings, string> = {
  entryFee: 'entry fee',
  sowAmount: 'score of the week amount',
  prizeSplit: 'prize split',
  pointsWin: 'points for a win',
  pointsDraw: 'points for a draw',
  pointsBye: 'points for a bye',
  finalsFormat: 'finals format',
  drawnFinal: 'drawn final rule',
  draftRounds: 'draft rounds',
  teamScoring: 'team scoring',
  changesAllowed: 'list changes allowed',
  slots: 'team positions',
  scoreEntry: 'score entry',
  statPoints: 'points for each stat',
}

const sameSetting = (key: keyof SeasonSettings, a: SeasonSettings, b: SeasonSettings) =>
  key === 'statPoints' ? sameWorth(a, b) : JSON.stringify(a[key]) === JSON.stringify(b[key])

/** The season's settings as they are now, with only what `mine` changed from `was`. */
export function mergeSettings(season: Season, mine: SettingsSeen, was: SettingsSeen): SettingsSeen {
  const now = season.settings
  const clashes: string[] = []
  const settings = { ...now }
  const take = <K extends keyof SeasonSettings>(key: K) => {
    if (sameSetting(key, mine.settings, was.settings)) return
    if (!sameSetting(key, now, was.settings) && !sameSetting(key, now, mine.settings)) clashes.push(settingNames[key])
    settings[key] = mine.settings[key]
  }
  ;(Object.keys(settingNames) as (keyof SeasonSettings)[]).forEach(take)
  const kept = mine.status === was.status
  if (!kept && season.status !== was.status && season.status !== mine.status) clashes.push('season status')
  if (clashes.length) throw clash(clashes)
  return { settings, status: kept ? season.status : mine.status }
}

/**
 * Stat by stat, so one person can enter a player's goals while another enters their tackles: what
 * `mine` changed from `was`, else what's there `now`. `clash` when both changed the same stat.
 */
export function mergeStats(was: StatLine | undefined, mine: StatLine, now: StatLine | undefined): { stats: StatLine; clash: boolean } {
  const stats: StatLine = {}
  let clash = false
  for (const stat of STATS) {
    const [before, wanted, current] = [was?.[stat], mine[stat], now?.[stat]]
    if (wanted !== before && current !== before && current !== wanted) clash = true
    const value = wanted === before ? current : wanted
    if (value !== undefined) stats[stat] = value
  }
  return { stats, clash }
}

/** Score edits as they land on a round as it is now: on the right player, undoing nobody's. */
export function placeScoreEdits(round: Round, edits: ScoreEdit[]): ScoreEdit[] {
  const clashes: string[] = []
  const placed = edits.map((e) => {
    if (!e.player) return e
    const match = round.matches[e.match]
    const lineup = (e.side === 'home' ? match?.homeLineup : match?.awayLineup) ?? []
    const key = playerKey({ player: e.player, club: e.club ?? null })
    const at = lineup[e.slot] && playerKey(lineup[e.slot]) === key ? e.slot : lineup.findIndex((s) => playerKey(s) === key)
    if (at < 0) throw new ChangedError(`${e.player} isn't in that team any more. Check the team, then enter the scores again.`)
    const slot = lineup[at]
    const settled = { ...e, slot: at }
    if (!e.was) return settled
    if (!e.stats) {
      if (e.points !== undefined && slot.points !== (e.was.points ?? null) && slot.points !== e.points) clashes.push(nowAt(slot))
      return settled
    }
    const merged = mergeStats(e.was.stats, e.stats, slot.stats)
    if (merged.clash) clashes.push(nowAt(slot))
    return { ...settled, stats: merged.stats }
  })
  if (clashes.length) throw clash(clashes)
  return placed
}

const nowAt = (s: { player: string; points: number | null }) => `${s.player} (now ${s.points ?? 'blank'})`
