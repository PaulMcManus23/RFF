import { useSeason } from '@/lib/rff/use-season'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { PageShell } from '../components/page-shell'

export function RulesPage() {
  const { data: season, isLoading, error } = useSeason()
  if (!season) return <PageShell title='Rules' loading={isLoading} error={error} />
  const s = season.settings
  const items: [string, string][] = [
    ['Coaches', String(season.coaches.length)],
    ['Lineup', '3 forwards, 3 midfielders, 1 tackler, 1 ruck, plus one emergency per position'],
    ['Emergencies', 'Score only if a starter in the same position does not play'],
    ['Ladder', `Win ${s.pointsWin}, draw ${s.pointsDraw}. Level on points goes to points for.`],
    ['Score of the week', `$${s.sowAmount} to the round's highest score; ties share`],
    ['Entry', `$${s.entryFee} per coach`],
    ['Prize split', s.prizeSplit.map((p, i) => `${['1st', '2nd', '3rd'][i]} ${p * 100}%`).join(', ') + ' of the pool after SOW'],
    ['Finals', 'Top 4, page playoff'],
    ['Team changes', `${s.changesAllowed} a season; delisted players are dead`],
    ['Team deadline', "First bounce of the round's first game. Miss it and last week's team stands."],
  ]
  const scoring: [string, string][] = [
    ['Forward', '6 per goal, 1 per behind'],
    ['Midfielder', '1 per disposal'],
    ['Tackler', '4 per tackle'],
    ['Ruck', '1 per hit-out, 2 per mark'],
  ]
  return (
    <PageShell title='Rules' description={`Season ${season.season} settings. The admin's ruling is final.`}>
      <div className='grid gap-4 lg:grid-cols-3'>
        <Card className='lg:col-span-2'>
          <CardHeader>
            <CardTitle>Competition</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className='divide-y'>
              {items.map(([k, v]) => (
                <div key={k} className='grid gap-1 py-2.5 sm:grid-cols-[12rem_1fr]'>
                  <dt className='font-medium'>{k}</dt>
                  <dd className='text-muted-foreground'>{v}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Scoring</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className='divide-y'>
              {scoring.map(([k, v]) => (
                <div key={k} className='py-2.5'>
                  <dt className='font-medium'>{k}</dt>
                  <dd className='text-muted-foreground'>{v}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      </div>
    </PageShell>
  )
}
