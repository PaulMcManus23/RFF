import { useState } from 'react'
import { toast } from 'sonner'
import { useLeagueCommand, useSeason } from '@/lib/league/hooks'
import { money, statusLabels } from '@/lib/rff/labels'
import { prizeFor } from '@/lib/rff/money'
import { scoringFixed, STATS, statLabels } from '@/lib/rff/stat-scoring'
import type { Position, ScoreEntry, SeasonSettings, SeasonStatus, SlotCode, Stat, StatLine } from '@/lib/rff/types'

const POSITIONS: { pos: Position; label: string }[] = [
  { pos: 'F', label: 'Forwards' },
  { pos: 'M', label: 'Midfielders' },
  { pos: 'T', label: 'Tacklers' },
  { pos: 'R', label: 'Rucks' },
]
const EMERGENCIES: SlotCode[] = ['EF', 'EM', 'ET', 'ER']

export function slotsFrom(counts: Record<Position, number>, emergencies: boolean): SlotCode[] {
  const starters = POSITIONS.flatMap(({ pos }) => Array<SlotCode>(Math.max(0, counts[pos])).fill(pos))
  return emergencies ? [...starters, ...EMERGENCIES] : starters
}

/** A stat's worth as typed: nothing is left out rather than stored as 0. */
const worth = (line: StatLine, stat: Stat, n: number): StatLine => {
  const { [stat]: _, ...rest } = line
  return n ? { ...rest, [stat]: n } : rest
}

type SaveArgs = { year: number; settings: SeasonSettings; status: SeasonStatus }

/** Season setup form: an editable copy of the settings, a live money preview and save. */
export function useSeasonSetup() {
  const query = useSeason()
  const [draft, setDraft] = useState<SeasonSettings | null>(null)
  const [status, setStatus] = useState<SeasonStatus | null>(null)
  const [newSeasonOpen, setNewSeasonOpen] = useState(false)
  const save = useLeagueCommand((g, a: SaveArgs) => g.saveSettings(a.year, a.settings, a.status))
  const season = query.data
  if (!season) return { ready: false as const, isLoading: query.isLoading, error: query.error }

  const s = draft ?? season.settings
  const st = status ?? season.status
  const set = <K extends keyof SeasonSettings>(key: K, value: SeasonSettings[K]) => setDraft({ ...s, [key]: value })
  const counts = Object.fromEntries(POSITIONS.map(({ pos }) => [pos, s.slots.filter((x) => x === pos).length])) as Record<Position, number>
  const emergencies = s.slots.some((x) => x.startsWith('E'))
  const regularRounds = season.rounds.filter((r) => r.stage === 'regular').length
  const pool = season.coaches.length * s.entryFee
  const prizePool = pool - regularRounds * s.sowAmount
  const splitTotal = Math.round(s.prizeSplit.reduce((a, b) => a + b, 0) * 100)
  const fixed = scoringFixed(season.status)

  return {
    ready: true as const,
    season,
    description: `Rules for ${season.season}. Each season keeps its own settings, coaches and AFL lists.`,
    startNextLabel: `Start ${season.season + 1}`,
    newSeasonOpen,
    openNewSeason: () => setNewSeasonOpen(true),
    setNewSeasonOpen,
    settings: s,
    status: {
      year: String(season.season),
      value: st,
      options: Object.entries(statusLabels).map(([value, label]) => ({ value, label })),
      set: (v: string) => setStatus(v as SeasonStatus),
      badges: [`${season.coaches.length} coaches`, `${regularRounds} rounds`, `${season.players.length} AFL players`],
    },
    money: {
      summary: `Pool ${money(pool)} · prize pool ${money(prizePool)} after ${regularRounds} SOWs`,
      setEntryFee: (n: number) => set('entryFee', n),
      setSow: (n: number) => set('sowAmount', n),
      shares: s.prizeSplit.map((p, i) => ({
        label: `Place ${i + 1} share`,
        percent: Math.round(p * 100),
        set: (n: number) => set('prizeSplit', s.prizeSplit.map((x, j) => (j === i ? n / 100 : x))),
      })),
      prizes: s.prizeSplit.map((p) => money(prizeFor(prizePool, p))).join(' · '),
      splitError: splitTotal === 100 ? null : `Adds up to ${splitTotal}%, needs 100%`,
    },
    ladder: {
      setWin: (n: number) => set('pointsWin', n),
      setDraw: (n: number) => set('pointsDraw', n),
      setBye: (n: number) => set('pointsBye', n),
      setFinals: (v: string) => set('finalsFormat', v as SeasonSettings['finalsFormat']),
      setDrawnFinal: (v: string) => set('drawnFinal', v as SeasonSettings['drawnFinal']),
      setTeamScoring: (v: string) => set('teamScoring', v as SeasonSettings['teamScoring']),
    },
    teams: {
      size: `${s.slots.length} players named each round.`,
      setDraftRounds: (n: number) => set('draftRounds', n),
      setChanges: (n: number) => set('changesAllowed', n),
      positions: POSITIONS.map(({ pos, label }) => ({
        id: `pos-${pos}`,
        label,
        count: counts[pos],
        set: (n: number) => set('slots', slotsFrom({ ...counts, [pos]: n }, emergencies)),
      })),
      emergencies,
      emergencyHelp:
        s.teamScoring === 'best-of'
          ? 'Competes with the starters at its position: the top scores count.'
          : 'Comes in for the first starter at that position who doesn\u2019t play.',
      setEmergencies: (on: boolean) => set('slots', slotsFrom(counts, on)),
    },
    scoring: {
      fixed,
      entry: s.scoreEntry,
      setEntry: (v: string) => set('scoreEntry', v as ScoreEntry),
      entryOptions: [
        { value: 'stats', label: 'Stats: enter goals, tackles and so on; points are worked out' },
        { value: 'points', label: 'Points: enter each player\u2019s points' },
      ],
      stats: STATS.map((stat) => ({ key: stat, label: statLabels[stat].many.replace(/^./, (c) => c.toUpperCase()) })),
      positions: POSITIONS.map(({ pos, label }) => ({
        pos,
        label,
        values: STATS.map((stat) => ({
          key: stat,
          label: `${label}: points per ${statLabels[stat].one}`,
          value: s.statPoints[pos]?.[stat] ?? 0,
          set: (n: number) => set('statPoints', { ...s.statPoints, [pos]: worth(s.statPoints[pos] ?? {}, stat, n) }),
        })),
      })),
      help: fixed
        ? `Fixed for ${season.season}: player scoring can only change before the season starts, so every round is scored the same way.`
        : 'A stat left at 0 doesn\u2019t score at that position, and isn\u2019t asked for. Fixed once the season starts.',
    },
    completeWarning:
      season.status === 'complete'
        ? `${season.season} is complete. Changing its rules recalculates the ladder and money for that season.`
        : null,
    canSave: (draft !== null || status !== null) && splitTotal === 100 && !save.isPending,
    saving: save.isPending,
    save: async () => {
      try {
        await save.mutateAsync({ year: season.season, settings: s, status: st })
        setDraft(null)
        setStatus(null)
        toast.success('Season settings saved.')
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Could not save.')
      }
    },
  }
}

export type SeasonSetupVm = Extract<ReturnType<typeof useSeasonSetup>, { ready: true }>
