import { Bot, CloudDownload, FileUp, Upload } from 'lucide-react'
import type { Season } from '@/lib/rff/types'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { useAflImport } from '../use-afl-import'

type Props = { season: Season; open: boolean; onOpenChange: (open: boolean) => void }

export function ImportDialog({ season, open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <ImportForm season={season} onClose={() => onOpenChange(false)} />}
    </Dialog>
  )
}

const PLACEHOLDER = 'One player per line:\nNick Daicos, COL\nMax Gawn (MEL)\nplayer,club header rows and club names work too'

function ImportForm({ season, onClose }: { season: Season; onClose: () => void }) {
  const vm = useAflImport(season, onClose)
  return (
    <DialogContent className='sm:max-w-2xl'>
      <DialogHeader>
        <DialogTitle>{vm.title}</DialogTitle>
        <DialogDescription>
          Replaces the season's player pool. Players already on a coach's list are kept, and traded players keep their
          spot with the new club.
        </DialogDescription>
      </DialogHeader>

      <Tabs defaultValue='paste'>
        <TabsList>
          <TabsTrigger value='paste'>
            <FileUp /> Fetch or paste
          </TabsTrigger>
          <TabsTrigger value='claude'>
            <Bot /> Ask Claude
          </TabsTrigger>
        </TabsList>

        <TabsContent value='paste' className='grid gap-3'>
          <Textarea
            value={vm.text}
            onChange={(e) => vm.setText(e.target.value)}
            rows={7}
            className='max-h-64 font-mono text-xs'
            placeholder={PLACEHOLDER}
            aria-label='Club lists'
          />
          <div className='flex flex-wrap items-center gap-2 text-sm'>
            <Button variant='outline' size='sm' onClick={vm.fetchFromAfl} loading={vm.fetching}>
              <CloudDownload /> Fetch from the AFL
            </Button>
            <Button variant='outline' size='sm' asChild>
              <label>
                <Upload /> Upload CSV
                <input type='file' accept='.csv,.txt,.tsv' className='sr-only' onChange={(e) => vm.readFile(e.target.files)} />
              </label>
            </Button>
            {vm.readSummary && <span className='text-muted-foreground'>{vm.readSummary}</span>}
          </div>

          {vm.stats.length > 0 && (
            <div className='grid grid-cols-2 gap-2 sm:grid-cols-4'>
              {vm.stats.map((s) => (
                <div key={s.label} className='rounded-md border p-2'>
                  <div className='text-xs text-muted-foreground'>{s.label}</div>
                  <div className='text-lg font-semibold tabular-nums'>{s.value}</div>
                </div>
              ))}
            </div>
          )}
          {vm.moved && <p className='text-xs text-muted-foreground'>{vm.moved}</p>}
          {vm.respelled && <p className='max-h-24 overflow-auto text-xs text-muted-foreground'>{vm.respelled}</p>}
          {vm.kept && (
            <Alert>
              <AlertTitle>{vm.kept.title}</AlertTitle>
              <AlertDescription>{vm.kept.detail}</AlertDescription>
            </Alert>
          )}
          {vm.errors.length > 0 && (
            <ul className='max-h-24 overflow-auto rounded-md border p-2 text-xs text-destructive'>
              {vm.errors.map((e) => (
                <li key={e.key}>{e.text}</li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value='claude' className='grid gap-3 text-sm'>
          <p>In a Claude session on your computer, with the RFF connector added, ask something like:</p>
          <blockquote className='rounded-md border-s-4 border-primary bg-muted p-3'>{vm.claude.prompt}</blockquote>
          <p className='text-muted-foreground'>
            Claude posts the lists to the RFF API as a dry run, shows you the same new / changed / removed summary as this
            screen, and applies them once you say so. Every import goes in the activity log.
          </p>
          <pre className='overflow-auto rounded-md bg-muted p-3 font-mono text-xs'>{vm.claude.request}</pre>
          <Button variant='outline' className='justify-self-start' disabled>
            Create an API token (needs the API)
          </Button>
        </TabsContent>
      </Tabs>

      <DialogFooter>
        <Button variant='outline' onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={vm.apply} disabled={!vm.canApply} loading={vm.applying}>
          {vm.applyLabel}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
