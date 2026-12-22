import { useState } from 'react'
import { ArrowDown, ArrowUp, Star, UserPlus, X } from 'lucide-react'
import type { PoolPlayer } from '@/lib/rff/list-rules'
import { NOTE_LENGTH } from '@/lib/rff/wish-list'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import type { PersonalView, TakenWish } from '../use-personal-view'

type Props = {
  wishes: PersonalView['wishes']
  canPick: boolean
  onChoose: (p: PoolPlayer) => void
  className?: string
}

/** The coach's wish list in priority order: who's left, then who's gone. */
export function WishList({ wishes, canPick, onChoose, className }: Props) {
  return (
    <Card className={cn('gap-3', className)}>
      <CardHeader>
        <CardTitle className='flex items-center gap-2'>
          <Star className='size-5 text-primary' /> Wish list
        </CardTitle>
        <CardDescription>
          {wishes.summary} Saved in this browser only.
        </CardDescription>
      </CardHeader>
      <CardContent className='max-h-[28rem] overflow-auto'>
        <ol className='divide-y'>
          {wishes.available.map((w) => (
            <li key={w.key} className='flex items-center gap-2 py-1.5'>
              <span className='w-5 shrink-0 text-end text-sm text-muted-foreground tabular-nums'>
                {w.rank}
              </span>
              <WishDetail wish={w} />
              {canPick && (
                <Button
                  size='sm'
                  onClick={() => onChoose(w.pick)}
                  aria-label={`Draft ${w.player} from your wish list`}
                >
                  <UserPlus /> Draft
                </Button>
              )}
              <span className='flex shrink-0'>
                <Button
                  variant='ghost'
                  size='icon'
                  className='size-8'
                  disabled={!w.moveUp}
                  onClick={() => w.moveUp?.()}
                  aria-label={`Move ${w.player} up`}
                >
                  <ArrowUp />
                </Button>
                <Button
                  variant='ghost'
                  size='icon'
                  className='size-8'
                  disabled={!w.moveDown}
                  onClick={() => w.moveDown?.()}
                  aria-label={`Move ${w.player} down`}
                >
                  <ArrowDown />
                </Button>
                <RemoveWish wish={w} />
              </span>
            </li>
          ))}
        </ol>
        {wishes.taken.length > 0 && (
          <>
            <h3 className='mt-3 border-t pt-3 text-xs font-medium text-muted-foreground'>
              Already drafted
            </h3>
            <ul className='divide-y'>
              {wishes.taken.map((w) => (
                <li key={w.key} className='flex items-center gap-2 py-1.5 ps-7'>
                  <WishDetail wish={w} taken />
                  <RemoveWish wish={w} />
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function RemoveWish({ wish }: { wish: TakenWish }) {
  return (
    <Button
      variant='ghost'
      size='icon'
      className='size-8 shrink-0'
      onClick={wish.remove}
      aria-label={`Remove ${wish.player} from your wish list`}
    >
      <X />
    </Button>
  )
}

/** The player and the coach's note: text until it's pressed, then a box to type in. */
function WishDetail({
  wish,
  taken = false,
}: {
  wish: TakenWish
  taken?: boolean
}) {
  const [editing, setEditing] = useState(false)
  return (
    <div className='min-w-0 flex-1'>
      <div
        className={cn(
          'truncate font-medium',
          taken && 'text-muted-foreground line-through'
        )}
      >
        {wish.player}
      </div>
      <div className='text-xs text-muted-foreground'>{wish.detail}</div>
      {editing ? (
        <Input
          autoFocus
          value={wish.note}
          onChange={(e) => wish.setNote(e.target.value)}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) =>
            (e.key === 'Enter' || e.key === 'Escape') && setEditing(false)
          }
          maxLength={NOTE_LENGTH}
          placeholder='Add a note'
          aria-label={`Note on ${wish.player}`}
          className='mt-1 h-8'
        />
      ) : (
        <button
          type='button'
          onClick={() => setEditing(true)}
          aria-label={
            wish.note
              ? `Edit note on ${wish.player}: ${wish.note}`
              : `Add a note on ${wish.player}`
          }
          className={cn(
            'block max-w-full rounded-sm py-0.5 text-start text-xs break-words hover:underline',
            !wish.note && 'text-primary'
          )}
        >
          {wish.note || 'Add note'}
        </button>
      )}
    </div>
  )
}
