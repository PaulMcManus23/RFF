import { NumberField } from '@/components/number-field'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import type { SeasonSetupVm } from '../use-season-setup'

export function SeasonStatusCard({ status }: { status: SeasonSetupVm['status'] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Season</CardTitle>
        <CardDescription>The status decides what coaches can do: draft, name teams, enter scores.</CardDescription>
      </CardHeader>
      <CardContent className='grid gap-4 sm:grid-cols-2'>
        <div className='grid gap-1.5'>
          <Label htmlFor='year'>Year</Label>
          <Input id='year' value={status.year} disabled />
        </div>
        <div className='grid gap-1.5'>
          <Label htmlFor='status'>Status</Label>
          <Select value={status.value} onValueChange={status.set}>
            <SelectTrigger id='status' className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {status.options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className='flex flex-wrap gap-2 sm:col-span-2'>
          {status.badges.map((b) => (
            <Badge key={b} variant='secondary'>
              {b}
            </Badge>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

type MoneyProps = { money: SeasonSetupVm['money']; entryFee: number; sow: number }

export function MoneyCard({ money, entryFee, sow }: MoneyProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Money</CardTitle>
        <CardDescription>{money.summary}</CardDescription>
      </CardHeader>
      <CardContent className='grid gap-4 sm:grid-cols-2'>
        <NumberField id='entry' label='Entry fee' value={entryFee} onChange={money.setEntryFee} suffix='$' />
        <NumberField id='sow' label='Score of the week' value={sow} onChange={money.setSow} suffix='$' />
        <div className='grid gap-1.5 sm:col-span-2'>
          <Label>Prize split (1st, 2nd, 3rd)</Label>
          <div className='grid grid-cols-3 gap-2'>
            {money.shares.map((share) => (
              <NumberField key={share.label} id={share.label} value={share.percent} onChange={share.set} suffix='%' />
            ))}
          </div>
          <p className='text-xs text-muted-foreground'>{money.prizes}</p>
          {money.splitError && <p className='text-xs text-destructive'>{money.splitError}</p>}
        </div>
      </CardContent>
    </Card>
  )
}

type LadderProps = { ladder: SeasonSetupVm['ladder']; settings: SeasonSetupVm['settings'] }

export function LadderFinalsCard({ ladder, settings }: LadderProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Ladder and finals</CardTitle>
      </CardHeader>
      <CardContent className='grid gap-4 sm:grid-cols-3'>
        <NumberField id='win' label='Win' value={settings.pointsWin} onChange={ladder.setWin} suffix='pts' />
        <NumberField id='draw' label='Draw' value={settings.pointsDraw} onChange={ladder.setDraw} suffix='pts' />
        <NumberField id='bye' label='Bye' value={settings.pointsBye} onChange={ladder.setBye} suffix='pts' />
        <div className='grid gap-1.5 sm:col-span-3'>
          <Label htmlFor='finals'>Finals</Label>
          <Select value={settings.finalsFormat} onValueChange={ladder.setFinals}>
            <SelectTrigger id='finals' className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='top4'>Top 4, page playoff (1v2, 3v4, prelim, grand final)</SelectItem>
              <SelectItem value='top5' disabled>
                Top 5 (old rules), coming later
              </SelectItem>
              <SelectItem value='top6' disabled>
                Top 6, coming later
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className='grid gap-1.5 sm:col-span-3'>
          <Label htmlFor='team-scoring'>Weekly team score</Label>
          <Select value={settings.teamScoring} onValueChange={ladder.setTeamScoring}>
            <SelectTrigger id='team-scoring' className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='best-of'>Best scores: top scores at each position count, emergency included</SelectItem>
              <SelectItem value='emergencies'>Emergencies: only come in for a starter who didn't play</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className='grid gap-1.5 sm:col-span-3'>
          <Label htmlFor='drawn'>Drawn final</Label>
          <Select value={settings.drawnFinal} onValueChange={ladder.setDrawnFinal}>
            <SelectTrigger id='drawn' className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='higher-seed'>Higher ladder position goes through</SelectItem>
              <SelectItem value='points-for'>More season points for goes through</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>
  )
}

type TeamsProps = { teams: SeasonSetupVm['teams']; settings: SeasonSetupVm['settings'] }

export function ListsTeamsCard({ teams, settings }: TeamsProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Lists and teams</CardTitle>
        <CardDescription>{teams.size}</CardDescription>
      </CardHeader>
      <CardContent className='grid gap-4'>
        <div className='grid gap-4 sm:grid-cols-2'>
          <NumberField id='rounds' label='Draft rounds' value={settings.draftRounds} onChange={teams.setDraftRounds} />
          <NumberField id='changes' label='List changes per season' value={settings.changesAllowed} onChange={teams.setChanges} />
        </div>
        <div className='grid grid-cols-2 gap-4 sm:grid-cols-4'>
          {teams.positions.map((p) => (
            <NumberField key={p.id} id={p.id} label={p.label} value={p.count} onChange={p.set} />
          ))}
        </div>
        <label className='flex items-center justify-between gap-4 rounded-md border p-3 text-sm'>
          <span>
            <span className='font-medium'>One emergency per position</span>
            <span className='block text-muted-foreground'>{teams.emergencyHelp}</span>
          </span>
          <Switch checked={teams.emergencies} onCheckedChange={teams.setEmergencies} />
        </label>
      </CardContent>
    </Card>
  )
}

export function ScoringCard({ scoring }: { scoring: SeasonSetupVm['scoring'] }) {
  return (
    <Card className='lg:col-span-2'>
      <CardHeader>
        <CardTitle>Player scoring</CardTitle>
        <CardDescription>What each stat is worth at each position. An emergency scores as its position.</CardDescription>
      </CardHeader>
      <CardContent className='grid gap-4'>
        <div className='grid gap-1.5'>
          <Label htmlFor='score-entry'>Scores are entered as</Label>
          <Select value={scoring.entry} onValueChange={scoring.setEntry} disabled={scoring.fixed}>
            <SelectTrigger id='score-entry' className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {scoring.entryOptions.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className='overflow-x-auto'>
          <table className='w-full min-w-[34rem] text-sm'>
            <thead>
              <tr className='text-muted-foreground'>
                <th className='py-1 text-start font-medium'>Points per</th>
                {scoring.stats.map((st) => (
                  <th key={st.key} className='px-1 py-1 text-end font-medium'>
                    {st.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {scoring.positions.map((p) => (
                <tr key={p.pos} className='border-t'>
                  <th className='py-1.5 pe-2 text-start font-medium'>{p.label}</th>
                  {p.values.map((v) => (
                    <td key={v.key} className='px-1 py-1.5'>
                      <Input
                        type='number'
                        inputMode='numeric'
                        min={0}
                        value={v.value}
                        disabled={scoring.fixed}
                        onChange={(e) => v.set(e.target.valueAsNumber || 0)}
                        aria-label={v.label}
                        className='h-8 text-end tabular-nums'
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className='text-xs text-muted-foreground'>{scoring.help}</p>
      </CardContent>
    </Card>
  )
}
