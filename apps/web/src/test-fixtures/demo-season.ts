// A fictional league for Storybook, tests and screenshots. No real coaches, money or
// lineups: the league's own data never goes into this public repo.
import { STANDARD_STAT_POINTS, statPointsFor } from '@/lib/rff/stat-scoring'
import { ladder, matchResult } from '@/lib/rff/compute'
import { submitLineup } from '@/lib/rff/lineup-rules'
import { applyListChange, availablePlayers } from '@/lib/rff/list-rules'
import { createPreviewGateway } from '@/lib/league/preview-gateway'
import { demoForm, demoPlayerSeason, demoRoundGames } from './demo-form'
import type { StatRound } from '@/lib/rff/player-stats'
import type { Coach, ListEntry, Match, Round, Season, Slot, SlotCode, StatLine } from '@/lib/rff/types'
import type { Wish } from '@/lib/rff/wish-list'

function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = rng(2026)
const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)]
const between = (lo: number, hi: number) => Math.round(lo + rand() * (hi - lo))

const coachNames = ['Alex', 'Billie', 'Casey', 'Drew', 'Eden', 'Frankie', 'Gus', 'Harper']
const first = ['Tom', 'Jack', 'Sam', 'Will', 'Max', 'Nick', 'Josh', 'Lachie', 'Harry', 'Ben', 'Zac', 'Ollie', 'Charlie', 'Ned', 'Archie', 'Riley', 'Jye', 'Toby', 'Luke', 'Finn']
const last = ['Barker', 'Collins', 'Dawes', 'Ellery', 'Fowler', 'Grant', 'Hollis', 'Irving', 'Jarvis', 'Keane', 'Lowe', 'Merritt', 'Nolan', 'Oakes', 'Pryor', 'Quill', 'Rowe', 'Sutton', 'Tolley', 'Upton', 'Vance', 'Webb', 'Yates']
const clubs = ['ADE', 'BRI', 'CAR', 'COL', 'ESS', 'FRE', 'GEE', 'GCS', 'GWS', 'HAW', 'MEL', 'NTH', 'PTA', 'RIC', 'STK', 'SYD', 'WCE', 'WBD']
const slots: SlotCode[] = ['F', 'F', 'F', 'M', 'M', 'M', 'T', 'R', 'EF', 'EM', 'ET', 'ER']
// Roughly how each position scores under RFF rules.
const range: Record<string, [number, number]> = { F: [0, 36], M: [14, 38], T: [4, 40], R: [18, 60] }

const coaches: Coach[] = coachNames.map((name, i) => ({
  id: name.toLowerCase(),
  name,
  personId: name.toLowerCase(),
  draftPosition: i + 1,
  owed: 0,
  paid: i !== 6,
}))

const used = new Set<string>()
const lists: Record<string, ListEntry[]> = {}
const positions: Record<string, Record<string, ListEntry[]>> = {}
for (const c of coaches) {
  lists[c.id] = []
  positions[c.id] = { F: [], M: [], T: [], R: [] }
  const plan = ['F', 'F', 'F', 'F', 'F', 'M', 'M', 'M', 'M', 'M', 'M', 'T', 'T', 'T', 'R', 'R', 'R', 'F', 'M', 'T']
  plan.forEach((pos, i) => {
    let player: string
    do player = `${pick(first)} ${pick(last)}`
    while (used.has(player))
    used.add(player)
    const entry = { pick: String(i + 1), player, club: pick(clubs), change: false }
    lists[c.id].push(entry)
    positions[c.id][pos].push(entry)
  })
}

function lineup(coachId: string): Slot[] {
  const pools = positions[coachId]
  const take: Record<string, number> = { F: 0, M: 0, T: 0, R: 0 }
  return slots.map((pos) => {
    const p = pos.length === 1 ? pos : pos.slice(1)
    const entry = pools[p][take[p]++ % pools[p].length]
    const [lo, hi] = range[p]
    const dnp = rand() < (pos.length === 1 ? 0.08 : 0)
    return {
      pos,
      player: entry.player,
      club: entry.club,
      points: dnp ? null : between(lo, hi),
    }
  })
}

// Circle-method round robin over 8 coaches.
function fixture(roundNo: number): [string, string][] {
  const ids = coaches.map((c) => c.id)
  const fixed = ids[0]
  const rest = ids.slice(1)
  const k = (roundNo - 1) % rest.length
  const rot = [...rest.slice(k), ...rest.slice(0, k)]
  const all = [fixed, ...rot]
  return [0, 1, 2, 3].map((i) => [all[i], all[7 - i]] as [string, string])
}

const game = (home: string, away: string): Match => ({
  home,
  away,
  homeLineup: lineup(home),
  awayLineup: lineup(away),
})

const played: Round[] = Array.from({ length: 21 }, (_, i) => ({
  round: i + 1,
  stage: 'regular' as const,
  name: `Round ${i + 1}`,
  matches: fixture(i + 1).map(([h, a]) => game(h, a)),
}))

// Round 21 is still to come: teams are named but unscored, and Alex (the demo user) hasn't
// named one, so last week's team carries over.
const unscored = (coach: string, slots: Slot[]): Slot[] =>
  slots.map((s) => (coach === 'alex' ? { pos: s.pos, player: '', club: null, points: null } : { ...s, points: null }))
const rounds: Round[] = played.map((r) =>
  r.round !== 21
    ? r
    : { ...r, matches: r.matches.map((m) => ({ ...m, homeLineup: unscored(m.home, m.homeLineup), awayLineup: unscored(m.away!, m.awayLineup) })) }
)

// The season's AFL pool: everyone drafted plus undrafted players.
const pool = [
  ...Object.values(lists).flat().map(({ player, club }) => ({ player, club: club! })),
  ...Array.from({ length: 160 }, () => ({ player: `${pick(first)} ${pick(last)}`, club: pick(clubs) })),
]
  .filter((p, i, all) => all.findIndex((q) => q.player === p.player) === i)
  // Made-up AFL ids, far above any real player's. A few players have none yet.
  .map((p, i) => (i % 10 === 9 ? p : { ...p, aflId: 90_000_000 + i }))

const base: Season = {
  season: 2026,
  status: 'in-season',
  // Round 21 left open so the scores page has something to edit.
  lockedRounds: Array.from({ length: 20 }, (_, i) => i + 1),
  audit: [],
  settings: {
    entryFee: 125,
    sowAmount: 10,
    prizeSplit: [0.6, 0.3, 0.1],
    pointsWin: 4,
    pointsDraw: 2,
    pointsBye: 4,
    finalsFormat: 'top4',
    drawnFinal: 'higher-seed',
    draftRounds: 20,
    teamScoring: 'best-of',
    changesAllowed: 5,
    slots,
    // Like the workbook seasons: points entered per player.
    scoreEntry: 'points',
    statPoints: STANDARD_STAT_POINTS,
  },
  coaches,
  rounds,
  lists,
  players: pool,
  honourRoll: [2019, 2020, 2021, 2022, 2023, 2024, 2025].map((year) => ({
    year,
    winner: pick(coachNames),
    runnerUp: pick(coachNames),
  })),
  records: Array.from({ length: 10 }, (_, i) => ({
    round: String(between(1, 21)),
    year: between(2012, 2025),
    coach: pick(coachNames),
    score: 265 - i * 3,
  })),
}

// Finals from the generated ladder: wk1 1v2 + 3v4, prelim, grand final.
const top = ladder(base).map((r) => r.coach.id)
const wk1 = [game(top[0], top[1]), game(top[2], top[3])]
const [q, e] = wk1.map((m) => matchResult(m, 'best-of'))
const prelim = game(q.loser ?? top[1], e.winner ?? top[2])
const grand = game(q.winner ?? top[0], matchResult(prelim, 'best-of').winner ?? top[2])
base.rounds.push(
  { round: 22, stage: 'finals1', name: 'Finals week 1', matches: wk1 },
  { round: 23, stage: 'prelim', name: 'Preliminary final', matches: [prelim] },
  { round: 24, stage: 'grand', name: 'Enchilada Bowl', matches: [grand] }
)

// A few in-season list changes, made through the same rules the app uses.
let season: Season = base
const changes: [coach: string, outPick: string, round: number][] = [
  ['alex', '7', 4], ['alex', '15', 11], ['billie', '12', 6], ['casey', '3', 2], ['casey', '18', 9],
  ['casey', '19', 14], ['eden', '9', 8], ['frankie', '20', 5], ['harper', '11', 3], ['harper', '16', 10],
]
changes.forEach(([coachId, outPick, fromRound], i) => {
  const incoming = availablePlayers(season)[i * 7]
  const { season: next, action, detail } = applyListChange(season, { coachId, outPick, incoming, fromRound })
  const at = new Date(Date.UTC(2026, 2, 20 + fromRound * 7, 9, 30)).toISOString()
  season = { ...next, audit: [{ at, by: coachId[0].toUpperCase() + coachId.slice(1), action, detail }, ...next.audit] }
})
season.audit.push(
  { at: '2026-08-15T11:05:00Z', by: 'Drew', action: 'score', detail: 'Round 20: 24 scores updated' },
  { at: '2026-08-16T08:40:00Z', by: 'Alex', action: 'ruling', detail: 'Round 20: Gus\u2019s forward marked did not play, emergency counted' },
  { at: '2026-08-16T08:41:00Z', by: 'Alex', action: 'round-lock', detail: 'Round 20 locked' },
  { at: '2026-03-01T10:00:00Z', by: 'Alex', action: 'players', detail: 'AFL lists imported: 812 added, 0 changed club, 0 removed' },
  { at: '2026-03-08T09:00:00Z', by: 'Alex', action: 'coaches', detail: 'Draft order drawn: Alex, Billie, Casey, Drew, Eden, Frankie, Gus, Harper' }
)
season.audit.sort((a, b) => b.at.localeCompare(a.at))

export const demoSeason: Season = season

/** What the AFL's lists say in the demo: the same pool with every id, a trade, a new player and a longer first name. */
export const demoAflPlayers = [
  ...pool.map((p, i) => ({ ...p, aflId: 90_000_000 + i })).map((p, i) =>
    i === 0 ? { ...p, club: p.club === 'SYD' ? 'GEE' : 'SYD' } : i === 9 ? { ...p, player: p.player.replace('Nick', 'Nicholas') } : p
  ),
  { player: 'Brand New', club: 'RIC', aflId: 90_100_000 },
]

/** The demo's AFL rounds: 20 loaded, 21 part loaded (a match is still to finish) and 22 to come. */
const demoStatRounds = Array.from({ length: 22 }, (_, i): StatRound => {
  const round = i + 1
  const base = { round, name: `Round ${round}`, matches: 9 }
  if (round === 22) return { ...base, finished: 0, loaded: 0 }
  return { ...base, finished: round === 21 ? 8 : 9, loaded: round === 21 ? 4 : 9, fetchedAt: '2026-08-16T09:00:00Z' }
})

/** The demo's AFL byes: four clubs in round 12, two in 13 and two in 21. */
export const demoAflByes = { 12: ['ADE', 'COL', 'GEE', 'SYD'], 13: ['CAR', 'MEL'], 21: ['FRE', 'HAW'] }

/**
 * The demo season with 11 rounds played and the rest still to come, with the AFL's byes in. Alex
 * has named a team for round 13 already.
 */
export function demoMidSeason(): Season {
  const season = structuredClone(demoSeason)
  const blank = (slots: Slot[]) => slots.map(({ pos }): Slot => ({ pos, player: '', club: null, points: null }))
  const rounds = season.rounds
    .filter((r) => r.stage === 'regular')
    .map((r) => (r.round <= 11 ? r : { ...r, matches: r.matches.map((m) => ({ ...m, homeLineup: blank(m.homeLineup), awayLineup: blank(m.awayLineup) })) }))
  const middle = { ...season, rounds, lockedRounds: season.lockedRounds.filter((r) => r <= 11), aflByes: demoAflByes }
  const picks = season.lists.alex.filter((p) => !p.delisted && !demoAflByes[13].includes(p.club!)).slice(0, 12)
  return submitLineup(middle, { round: 13, coachId: 'alex', picks }, new Date('2026-06-01T00:00:00Z')).season
}

/**
 * A fresh in-memory gateway over a copy of the demo season (with any overrides), acting as Alex (an
 * admin). Other years in `years` are played-out copies of it, for the season switcher.
 */
export function createDemoGateway(
  overrides: Partial<Season> = {},
  { years, jottings }: { years?: number[]; jottings?: Wish[] } = {}
) {
  const main = overrides.season ?? demoSeason.season
  const formYear = (year: number) => (overrides.status === 'setup' || overrides.status === 'drafting' ? year - 1 : year)
  return createPreviewGateway({
    load: async (year) =>
      year === main
        ? { ...structuredClone(demoSeason), ...overrides }
        : { ...structuredClone(demoSeason), season: year, status: 'complete' },
    years: async () => years ?? [main],
    currentUser: () => 'Alex',
    now: () => new Date('2026-08-20T10:00:00Z'),
    aflPlayers: async () => demoAflPlayers,
    aflByes: async () => demoAflByes,
    statRounds: async () => demoStatRounds,
    jottings: (coachId) => (coachId === 'alex' ? (jottings ?? []) : []),
    roundGames: (_, round) => demoRoundGames(round, pool),
    // Before the season there's only last year's form.
    form: {
      all: (year) => demoForm(formYear(year), pool),
      one: (year, aflId) => demoPlayerSeason(formYear(year), aflId),
    },
    visits: {
      coaches: [{ coachId: 'alex', lastSeen: '2026-08-20T09:30:00Z', visits: 14 }],
      unlinked: [{ email: 'someone@example.com', lastSeen: '2026-08-12T09:30:00Z', visits: 1 }],
    },
  })
}

/**
 * The demo season entering stats, as seasons from 2027 do: in the open round (21) the first match
 * without Alex (whose team carries over) has stats in, the rest have nothing yet.
 */
export function demoStatsSeason(): Season {
  const season = structuredClone(demoSeason)
  const settings = { ...season.settings, scoreEntry: 'stats' as const }
  const sample: Record<string, StatLine> = {
    F: { goals: 2, behinds: 1 },
    M: { disposals: 22 },
    T: { tackles: 6 },
    R: { hitouts: 28, marks: 3 },
  }
  const open = (slots: Slot[], scored: boolean) =>
    slots.map(({ stats: _, ...s }) => {
      if (!scored || !s.player) return { ...s, points: null }
      const stats = sample[s.pos.slice(-1)]
      return { ...s, stats, points: statPointsFor(settings, s.pos, stats) }
    })
  return {
    ...season,
    settings,
    rounds: season.rounds.map((r) =>
      r.round !== 21
        ? r
        : {
            ...r,
            matches: r.matches.map((m, i, all) => {
              const scored = i === all.findIndex((x) => x.home !== 'alex' && x.away !== 'alex')
              return { ...m, homeLineup: open(m.homeLineup, scored), awayLineup: open(m.awayLineup, scored) }
            }),
          }
    ),
  }
}

/** The demo season with a match of rounds 20 (played) and 21 (open) split into two byes. */
export function demoByeSeason(): Season {
  const season = structuredClone(demoSeason)
  const split = ([first, ...others]: Match[]): Match[] => [
    ...others,
    { ...first, away: null, awayLineup: [] },
    { home: first.away!, away: null, homeLineup: first.awayLineup, awayLineup: [] },
  ]
  return { ...season, rounds: season.rounds.map((r) => (r.round < 20 ? r : { ...r, matches: split(r.matches) })) }
}
