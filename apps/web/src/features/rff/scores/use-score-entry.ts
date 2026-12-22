import { useState } from 'react'
import { toast } from 'sonner'
import { useLeagueCommand, useSeason } from '@/lib/league/hooks'
import { useSeasonRole } from '@/lib/league/season-scope'
import { scoreLineup } from '@/lib/rff/compute'
import { countedStats, scoreEntries, scoringRuleText, statLabels } from '@/lib/rff/stat-scoring'
import { effectiveLineup, isNamed } from '@/lib/rff/lineup-rules'
import type { ScoreEdit } from '@/lib/rff/season-commands'
import type { Round, Season, Slot, Stat, StatLine } from '@/lib/rff/types'

type Side = 'home' | 'away'
type Edits = Record<string, Omit<ScoreEdit, 'match' | 'side' | 'slot'>>
const keyOf = (match: number, side: Side, slot: number) => `${match}-${side}-${slot}`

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

/**
 * Score entry: any coach enters an open round's scores (each player's points, or their stats when
 * the season takes stats); admins also rule DNP and lock rounds.
 */
export function useScoreEntry() {
  const query = useSeason()
  const { isAdmin } = useSeasonRole()
  const [roundNo, setRoundNo] = useState<number | null>(null)
  const [edits, setEdits] = useState<Edits>({})
  const save = useLeagueCommand((g, a: { year: number; round: number; edits: ScoreEdit[] }) => g.saveScores(a.year, a.round, a.edits))
  const lock = useLeagueCommand((g, a: { year: number; round: number; locked: boolean }) => g.setRoundLock(a.year, a.round, a.locked))
  const season = query.data
  if (!season) return { ready: false as const, isLoading: query.isLoading, error: query.error, notStarted: null }
  if (!season.rounds.length)
    return { ready: false as const, isLoading: false, error: null, notStarted: `${season.season} has no rounds to score yet.` }

  const current = roundNo ?? defaultRound(season)
  const round = season.rounds.find((r) => r.round === current)!
  const locked = season.lockedRounds.includes(current)
  const changed = Object.keys(edits).length
  const coach = (id: string) => season.coaches.find((c) => c.id === id)!
  const edit = (k: string, e: Edits[string]) => setEdits((cur) => ({ ...cur, [k]: { ...cur[k], ...e } }))

  const { settings } = season
  const entry = scoreEntries[settings.scoreEntry]
  // The slot as it will be saved (same rules as the command), so totals update as you type.
  const applied = (s: Slot, e: Edits[string] | undefined): Slot => {
    if (!e) return s
    try {
      return { ...entry(s, e, settings), ...('dnp' in e ? { dnp: e.dnp } : {}) }
    } catch {
      return s
    }
  }

  const sideVm = (mi: number, side: Side, coachId: string, lineup: Slot[], carried: boolean) => {
    const slots = lineup.map((s, si) => applied(s, edits[keyOf(mi, side, si)]))
    const scored = scoreLineup(slots, season.settings.teamScoring)
    return {
      coach: coach(coachId),
      carriedNote: carried ? 'No team named: last round’s team plays' : null,
      total: scored.total,
      slots: slots.map((s, si) => {
        const k = keyOf(mi, side, si)
        return {
          key: k,
          pos: s.pos,
          isEmergency: s.pos.length === 2,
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
            set: (v: string) => edit(k, { stats: withStat(edits[k]?.stats ?? s.stats ?? {}, stat, v) }),
          })),
          dnp: !!s.dnp,
          counts: scored.slots[si]?.counts ?? false,
          dirty: k in edits,
          setPoints: (v: string) => edit(k, { points: v === '' ? null : Number(v) }),
          setDnp: (v: boolean | 'indeterminate') => edit(k, { dnp: v === true }),
        }
      }),
    }
  }

  return {
    ready: true as const,
    entersStats: settings.scoreEntry === 'stats',
    entryNote:
      settings.scoreEntry === 'stats'
        ? 'Enter each player’s stats. Points are worked out with this season’s values.'
        : 'Enter each player’s points.',
    isAdmin,
    locked,
    lockedLabel: isAdmin ? 'Locked' : 'Locked by an admin',
    round: String(current),
    rounds: season.rounds.map((r) => ({
      value: String(r.round),
      label: `${roundLabel(r)}${season.lockedRounds.includes(r.round) ? ' · locked' : ''}`,
    })),
    selectRound: (v: string) => {
      setEdits({})
      setRoundNo(Number(v))
    },
    legend: (['F', 'M', 'T', 'R'] as const).map((p) => ({ pos: p, rule: scoringRuleText(season.settings.statPoints, p) })),
    // A coach who didn't name a team plays last round's (rule 2.6); saving scores carries it over.
    matches: round.matches.map((m, mi) => ({
      key: mi,
      home: sideVm(mi, 'home', m.home, effectiveLineup(season, round, m.home), !isNamed(m.homeLineup)),
      // Null for a bye: there's only one team to score.
      away: m.away === null ? null : sideVm(mi, 'away', m.away, effectiveLineup(season, round, m.away), !isNamed(m.awayLineup)),
    })),
    saveLabel: changed ? `Save ${changed}` : 'Save',
    canSave: changed > 0 && !locked && !save.isPending,
    saving: save.isPending,
    save: async () => {
      const list: ScoreEdit[] = Object.entries(edits).map(([k, e]) => {
        const [match, side, slot] = k.split('-')
        return { match: Number(match), side: side as Side, slot: Number(slot), ...e }
      })
      try {
        await save.mutateAsync({ year: season.season, round: current, edits: list })
        setEdits({})
        toast.success('Scores saved. The ladder is up to date.')
      } catch (e) {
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
