import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useFetchRoundStats, useLatestSeason, useLeagueCommand, useSeason } from '@/lib/league/hooks'
import { isChanged } from '@/lib/league/http-gateway'
import { useSeasonRole } from '@/lib/league/season-scope'
import { aflEdit, aflScores, compareWithAfl, type AflScore } from '@/lib/rff/afl-scores'
import { profileUrls } from '@/lib/rff/afl-profile'
import { scoreLineup } from '@/lib/rff/compute'
import { countedStats, scoreEntries, scoringRuleText, statLabels } from '@/lib/rff/stat-scoring'
import { aflRoundOf } from '@/lib/rff/afl-rounds'
import { effectiveLineup, isNamed } from '@/lib/rff/lineup-rules'
import type { ScoreEdit } from '@/lib/rff/season-commands'
import type { RoundStats } from '@/lib/rff/player-stats'
import type { Round, Season, Slot, Stat, StatLine } from '@/lib/rff/types'
import { countingRules, standingOf } from '../components/counting'
import { countOf } from '../format'
import { afterRefusal, editOf, isBeaten, keyOf, landing, toSend, withChange, without, type Change, type Edits, type Side } from './score-edits'

const roundLabel = (r: Round) => (r.stage === 'regular' ? `Round ${r.round}` : r.name)

/** Picks the first round still open for scores, else the latest round. */
export function defaultRound(season: Season) {
  return (season.rounds.find((r) => !season.lockedRounds.includes(r.round)) ?? season.rounds.slice(-1)[0])?.round ?? 1
}

/** A stat as typed: blank leaves it out. */
const withStat = (stats: StatLine, stat: Stat, value: string): StatLine => {
  const { [stat]: _, ...rest } = stats
  return value === '' ? rest : { ...rest, [stat]: Number(value) }
}

const manualNotes: Record<Extract<AflScore, { kind: 'manual' }>['why'], string> = {
  unlinked: 'Not linked to the AFL: enter it',
  twice: 'Played twice this round: enter it',
  'any-position': 'Any position: enter it',
}

/** Where a slot stands against the AFL's stats, once they're fetched. */
type Check = { afl: AflScore; result: ReturnType<typeof compareWithAfl>; ruledOut: boolean; filled: boolean }

/** The line under a player's name. A different score is worth a look; the rest is just information. */
function noteOf({ afl, result, ruledOut }: Check): { text: string; warn: boolean } | null {
  if (ruledOut) return null
  if (afl.kind === 'manual') return { text: manualNotes[afl.why], warn: true }
  if (afl.kind === 'waiting') return { text: 'Match not finished', warn: false }
  const text = afl.kind === 'absent' ? "Didn't play" : `AFL: ${afl.points}`
  if (result === 'different') return { text: afl.kind === 'absent' ? "AFL: didn't play" : text, warn: true }
  return result === 'blank' || afl.kind === 'absent' ? { text, warn: false } : null
}

function summaryOf(checks: Check[], { round }: RoundStats) {
  const count = (test: (c: Check) => boolean) => checks.filter(test).length
  const filled = count((c) => c.filled)
  const different = count((c) => c.result === 'different')
  const blank = count((c) => c.result === 'blank')
  const unlinked = count((c) => c.afl.kind === 'manual' && c.afl.why === 'unlinked')
  const known = count((c) => c.result !== null)
  const headline = filled
    ? `${countOf(filled, 'score')} filled in from the AFL. Check them, then save.`
    : different
      ? `${countOf(different, 'score')} ${different === 1 ? 'differs' : 'differ'} from the AFL.`
      : known
        ? 'Every score entered matches the AFL.'
        : 'Nothing to compare with the AFL yet.'
  const parts: [number, string][] = [
    [filled ? different : 0, `${different === 1 ? 'differs' : 'differ'} from what's entered`],
    [blank, 'blank here'],
    [count((c) => !c.ruledOut && c.afl.kind === 'absent'), "didn't play"],
    [count((c) => c.ruledOut), 'ruled out'],
    [count((c) => !c.ruledOut && c.afl.kind === 'waiting'), 'waiting on a match'],
    [count((c) => !c.ruledOut && c.afl.kind === 'manual' && c.afl.why !== 'unlinked'), 'to enter yourself'],
    [unlinked, 'not linked to the AFL'],
  ]
  return {
    headline,
    detail: [...parts.filter(([n]) => n).map(([n, what]) => `${n} ${what}`), `AFL ${round.name}: ${round.loaded} of ${round.matches} matches finished`].join(' · '),
    help: unlinked ? "To link players, an admin can fetch this season's lists under Admin, AFL players." : null,
  }
}

/**
 * Score entry: any coach enters an open round's scores (each player's points, or their stats when
 * the season takes stats), typed in or filled from the AFL's; admins also rule DNP and lock rounds.
 * A locked round's scores can still be checked against the AFL. The address can name the round (?round=5).
 */
export function useScoreEntry() {
  const query = useSeason()
  const { isAdmin } = useSeasonRole()
  const { round: asked } = useSearch({ strict: false })
  const navigate = useNavigate()
  const [edits, setEdits] = useState<Edits>({})
  const latest = useLatestSeason()
  const [fetched, setFetched] = useState<{ key: string; stats: RoundStats } | null>(null)
  const save = useLeagueCommand((g, a: { year: number; round: number; edits: ScoreEdit[] }) => g.saveScores(a.year, a.round, a.edits))
  const lock = useLeagueCommand((g, a: { year: number; round: number; locked: boolean }) => g.setRoundLock(a.year, a.round, a.locked))
  const season = query.data
  const current = season ? (season.rounds.find((r) => r.round === asked)?.round ?? defaultRound(season)) : 0
  const fetchStats = useFetchRoundStats(season?.season ?? 0)
  // Someone may move to another round or season while the AFL answers.
  const showing = useRef('')
  const roundKey = season ? `${season.season}|${current}` : ''
  useEffect(() => {
    showing.current = roundKey
  }, [roundKey])
  if (!season) return { ready: false as const, isLoading: query.isLoading, error: query.error, notStarted: null }
  if (!season.rounds.length)
    return { ready: false as const, isLoading: false, error: null, notStarted: `${season.season} has no rounds to score yet.` }

  const round = season.rounds.find((r) => r.round === current)!
  const locked = season.lockedRounds.includes(current)
  const changed = Object.keys(edits).length
  const coach = (id: string) => season.coaches.find((c) => c.id === id)!
  const edit = (k: string, saved: Slot, change: Change) => setEdits((cur) => withChange(cur, k, saved, change))

  const { settings } = season
  const entry = scoreEntries[settings.scoreEntry]
  // The slot as it will be saved (same rules as the command), so totals update as you type.
  const applied = (s: Slot, k: string): Slot => {
    const edit = editOf(edits, k, s)
    if (!edit) return s
    const e = landing(edit, s)
    try {
      return { ...entry(s, e, settings), ...('dnp' in e ? { dnp: e.dnp } : {}) }
    } catch {
      return s
    }
  }

  // A coach who didn't name a team plays last round's (rule 2.6); saving scores carries it over.
  const lineupOf = (coachId: string) => effectiveLineup(season, round, coachId)
  /** A round's teams by match and side, in the season given. */
  const lineupsIn = (s: Season) => (match: number, side: Side) => {
    const r = s.rounds.find((x) => x.round === current)
    const coachId = r?.matches[match]?.[side]
    return r && coachId ? effectiveLineup(s, r, coachId) : []
  }
  const stats = fetched?.key === roundKey ? fetched.stats : null
  const aflOf = stats && aflScores(season, stats)
  const profileUrl = profileUrls(season)
  const checks: Check[] = []

  const checkOf = (s: Slot, dirty: boolean): Check | null => {
    if (!aflOf || !s.player) return null
    const afl = aflOf(s)
    const result = compareWithAfl(season, s, afl)
    const check = { afl, result, ruledOut: !!s.dnp, filled: dirty && result === 'same' && afl.kind === 'played' }
    checks.push(check)
    return check
  }

  /** Fills blank scores from the AFL's stats. Anything typed or saved stays. */
  const fillFrom = (fresh: RoundStats) => {
    const of = aflScores(season, fresh)
    let fills: Edits = {}
    round.matches.forEach((m, mi) =>
      (['home', 'away'] as const).forEach((side) => {
        const coachId = m[side]
        if (!coachId) return
        lineupOf(coachId).forEach((s, si) => {
          const afl = s.player && !s.dnp && s.points === null ? of(s) : null
          const e = afl?.kind === 'played' ? aflEdit(season, afl) : null
          if (e) fills = withChange(fills, keyOf(mi, side, si), s, e)
        })
      })
    )
    setEdits((cur) => ({ ...fills, ...cur }))
  }

  const setDnp = (k: string, saved: Slot, dnp: boolean) =>
    setEdits((cur) => {
      const { dnp: _, ...rest } = editOf(cur, k, saved)?.change ?? {}
      const next = dnp === !!saved.dnp ? rest : { ...rest, dnp }
      const others = without(cur, k)
      return Object.keys(next).length ? withChange(others, k, saved, next) : others
    })

  const sideVm = (mi: number, side: Side, coachId: string, lineup: Slot[], carried: boolean) => {
    const slots = lineup.map((s, si) => applied(s, keyOf(mi, side, si)))
    const scored = scoreLineup(slots, season.settings.teamScoring)
    return {
      coach: coach(coachId),
      carriedNote: carried ? 'No team named: last round’s team plays' : null,
      total: scored.total,
      slots: slots.map((s, si) => {
        const k = keyOf(mi, side, si)
        const saved = lineup[si]
        const mine = editOf(edits, k, saved)
        const check = checkOf(s, !!mine)
        const use = check && !locked && (check.result === 'different' || check.result === 'blank') ? aflEdit(season, check.afl) : null
        return {
          key: k,
          ...standingOf(scored.slots[si]),
          firstEmergency: si === 8,
          player: s.player,
          named: !!s.player,
          points: s.points ?? '',
          pointsLabel: s.points === null ? '–' : String(s.points),
          stats: countedStats(settings, s.pos).map((stat) => ({
            key: stat,
            short: statLabels[stat].short,
            label: statLabels[stat].many,
            value: s.stats?.[stat] ?? '',
            set: (v: string) => edit(k, saved, { stats: withStat(mine?.change.stats ?? saved.stats ?? {}, stat, v) }),
          })),
          dnp: !!s.dnp,
          dirty: !!mine,
          setPoints: (v: string) => edit(k, saved, { points: v === '' ? null : Number(v) }),
          note: check && noteOf(check),
          useAfl: use ? () => edit(k, saved, use) : null,
          /** Someone else saved another score here while this one was being typed. */
          theirs:
            mine && isBeaten(mine, saved)
              ? { text: saved.points === null ? 'Someone else cleared this' : `Someone else entered ${saved.points}`, use: () => setEdits((cur) => without(cur, k)) }
              : null,
          /** What an admin can do from the player's name. */
          menu:
            isAdmin && !locked && s.player
              ? {
                  rule: s.dnp ? 'Undo did not play' : 'Rule as did not play',
                  toggleDnp: () => setDnp(k, saved, !s.dnp),
                  profile: profileUrl({ player: s.player, club: s.club ?? '' }) ?? null,
                }
              : null,
        }
      }),
    }
  }

  const matches = round.matches.map((m, mi) => ({
    key: mi,
    home: sideVm(mi, 'home', m.home, lineupOf(m.home), !isNamed(m.homeLineup)),
    // Null for a bye: there's only one team to score.
    away: m.away === null ? null : sideVm(mi, 'away', m.away, lineupOf(m.away), !isNamed(m.awayLineup)),
  }))

  return {
    ready: true as const,
    entersStats: settings.scoreEntry === 'stats',
    entryNote: locked
      ? 'This round’s scores are final. You can compare them with the AFL’s stats.'
      : settings.scoreEntry === 'stats'
        ? 'Enter each player’s stats, or fetch the AFL’s. Points are worked out with this season’s values.'
        : 'Enter each player’s points, or fetch the AFL’s stats to work them out.',
    rulingNote: isAdmin && !locked ? 'To rule that a player did not play, choose their name.' : null,
    isAdmin,
    locked,
    lockedLabel: isAdmin ? 'Locked' : 'Locked by an admin',
    round: String(current),
    rounds: season.rounds.map((r) => ({
      value: String(r.round),
      label: `${roundLabel(r)}${season.lockedRounds.includes(r.round) ? ' · locked' : ''}`,
    })),
    selectRound: (v: string) => void navigate({ to: '.', search: (prev) => ({ ...prev, round: Number(v) }) }),
    /** The round's own page, to read its results. */
    roundPage: { label: `View ${round.name}`, search: { round: current } },
    countingRule: countingRules[settings.teamScoring],
    legend: (['F', 'M', 'T', 'R'] as const).map((p) => ({ pos: p, rule: scoringRuleText(season.settings.statPoints, p) })),
    matches,
    afl: stats && summaryOf(checks, stats),
    fetchLabel: locked ? 'Compare with AFL' : 'Fetch AFL stats',
    fetching: fetchStats.isPending,
    canFetch: !fetchStats.isPending && !save.isPending,
    fetch: async () => {
      const key = roundKey
      try {
        const fresh = await fetchStats.mutateAsync(aflRoundOf(round))
        if (showing.current !== key) return
        setFetched({ key, stats: fresh })
        if (!locked) fillFrom(fresh)
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Could not fetch the AFL stats.')
      }
    },
    saveLabel: changed ? `Save ${changed}` : 'Save',
    canSave: changed > 0 && !locked && !save.isPending && !fetchStats.isPending,
    saving: save.isPending,
    save: async () => {
      try {
        await save.mutateAsync({ year: season.season, round: current, edits: toSend(edits, lineupsIn(season)) })
        setEdits({})
        toast.success('Scores saved. The ladder is up to date.')
      } catch (e) {
        if (isChanged(e)) setEdits((cur) => afterRefusal(cur, lineupsIn(latest(season.season) ?? season)))
        toast.error(e instanceof Error ? e.message : 'Could not save scores.')
      }
    },
    lockLabel: locked ? 'Unlock' : 'Lock round',
    canToggleLock: isAdmin && changed === 0 && !lock.isPending,
    locking: lock.isPending,
    toggleLock: async () => {
      try {
        await lock.mutateAsync({ year: season.season, round: current, locked: !locked })
        toast.success(`Round ${current} ${locked ? 'unlocked' : 'locked'}.`)
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Could not change the lock.')
      }
    },
  }
}

export type ScoreEntryVm = Extract<ReturnType<typeof useScoreEntry>, { ready: true }>
export type MatchSideVm = ScoreEntryVm['matches'][number]['home']
