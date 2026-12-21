// A fictional league for Storybook, tests and screenshots. No real coaches, money or
// lineups: the league's own data never goes into this public repo.
import { ladder, matchResult } from '@/lib/rff/compute'
import type { Coach, ListEntry, Match, Round, Season, Slot, SlotCode } from '@/lib/rff/types'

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

const rounds: Round[] = Array.from({ length: 21 }, (_, i) => ({
  round: i + 1,
  stage: 'regular' as const,
  name: `Round ${i + 1}`,
  matches: fixture(i + 1).map(([h, a]) => game(h, a)),
}))

const base: Season = {
  season: 2026,
  settings: {
    entryFee: 125,
    sowAmount: 10,
    prizeSplit: [0.6, 0.3, 0.1],
    pointsWin: 4,
    pointsDraw: 2,
    pointsBye: 4,
    finalsFormat: 'top4',
    changesAllowed: 5,
    slots,
  },
  coaches,
  rounds,
  lists,
  players: Array.from({ length: 40 }, () => ({ player: `${pick(first)} ${pick(last)}`, club: pick(clubs) })),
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
const [q, e] = wk1.map(matchResult)
const prelim = game(q.loser ?? top[1], e.winner ?? top[2])
const grand = game(q.winner ?? top[0], matchResult(prelim).winner ?? top[2])
base.rounds.push(
  { round: 22, stage: 'finals1', name: 'Finals week 1', matches: wk1 },
  { round: 23, stage: 'prelim', name: 'Preliminary final', matches: [prelim] },
  { round: 24, stage: 'grand', name: 'Enchilada Bowl', matches: [grand] }
)

export const demoSeason: Season = base
