import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageShell } from '../components/page-shell'
import { useActivityLog } from './use-activity-log'

export function AdminActivityPage() {
  const vm = useActivityLog()
  if (!vm.ready) return <PageShell title='Activity log' loading={vm.isLoading} error={vm.error} />
  return (
    <PageShell
      title='Activity log'
      description='Who changed what this season: scores, list changes, rulings and settings.'
      actions={
        <Select value={vm.type} onValueChange={vm.setType}>
          <SelectTrigger className='w-40' aria-label='Type'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {vm.types.map((t) => (
              <SelectItem key={t.value} value={t.value}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    >
      <Card className='gap-0 py-0'>
        <CardContent className='px-0'>
          {vm.empty ? (
            <p className='p-6 text-sm text-muted-foreground'>Nothing logged yet. Changes made in the app show up here.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className='ps-6'>When</TableHead>
                  <TableHead>Who</TableHead>
                  <TableHead className='max-sm:hidden'>Type</TableHead>
                  <TableHead className='pe-6'>What</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vm.rows.map((r) => (
                  <TableRow key={r.key}>
                    <TableCell className='ps-6 whitespace-nowrap text-muted-foreground tabular-nums'>{r.when}</TableCell>
                    <TableCell className='font-medium'>{r.by}</TableCell>
                    <TableCell className='max-sm:hidden'>
                      <Badge variant='secondary'>{r.type}</Badge>
                    </TableCell>
                    <TableCell className='pe-6 whitespace-normal'>{r.detail}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </PageShell>
  )
}
