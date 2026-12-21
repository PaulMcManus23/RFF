import { useSeason } from '@/lib/league/hooks'
import { money } from '@/lib/rff/money'
import { aud, ordinal, percent } from '../format'

export type MoneyStat = { title: string; value: string; detail: string }

export type MoneyRow = {
  id: string
  name: string
  draftPosition: number
  entry: string
  sow: string
  prize: string
  balance: string
  /** True when the coach owes the league. */
  owing: boolean
  paid: string
  paidUp: boolean
}

/** Money page: the pool, prizes and each coach's balance, worked out from the season's settings. */
export function useMoneyPage() {
  const { data: season, isLoading, error } = useSeason()
  if (!season) return { ready: false as const, isLoading, error }

  const m = money(season)
  const s = season.settings
  const regular = season.rounds.filter((r) => r.stage === 'regular').length
  const stats: MoneyStat[] = [
    { title: 'Pool', value: aud(m.pool), detail: `${season.coaches.length} coaches × ${aud(s.entryFee)}` },
    { title: 'Score of the week', value: aud(regular * s.sowAmount), detail: `${regular} rounds × ${aud(s.sowAmount)}` },
    { title: 'Prize pool', value: aud(m.prizePool), detail: s.prizeSplit.map(percent).join(' / ') },
    { title: 'Prizes', value: m.prizes.map(aud).join(' · '), detail: m.prizes.map((_, i) => ordinal(i)).join(' · ') },
  ]
  const rows: MoneyRow[] = m.rows.map((r) => ({
    id: r.coach.id,
    name: r.coach.name,
    draftPosition: r.coach.draftPosition,
    entry: aud(r.entry),
    sow: aud(r.sowMoney),
    prize: r.prize ? aud(r.prize) : '—',
    balance: aud(r.balance),
    owing: r.balance < 0,
    paid: r.coach.paid ? 'Paid' : 'Owing',
    paidUp: r.coach.paid,
  }))

  return {
    ready: true as const,
    description: 'Entry, score-of-the-week winnings and prize money.',
    stats,
    rows,
    note: 'Balance = carried over − entry + SOW + prize. Positive means the league owes the coach.',
  }
}
