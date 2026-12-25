import { useState } from 'react'
import { NOTE_LENGTH } from '@/lib/rff/wish-list'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import type { Jotting } from '../use-personal-view'
import { TagToggles } from './tag-toggles'

type Props = { jotting: Jotting; className?: string }

/** A player's tags (positions they could fill, and smokie on the wish list), and the coach's note. */
export function PlayerJotting({ jotting, className }: Props) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-2 pt-1', className)}>
      <TagToggles label={`Tags for ${jotting.player}`} toggles={jotting.tags} />
      <Note jotting={jotting} />
    </div>
  )
}

/** Text until it's pressed, then a box to type in. */
function Note({ jotting }: { jotting: Jotting }) {
  const [editing, setEditing] = useState(false)
  if (editing)
    return (
      <Input
        autoFocus
        value={jotting.note}
        onChange={(e) => jotting.setNote(e.target.value)}
        onBlur={() => setEditing(false)}
        onKeyDown={(e) =>
          (e.key === 'Enter' || e.key === 'Escape') && setEditing(false)
        }
        maxLength={NOTE_LENGTH}
        placeholder='Add a note'
        aria-label={`Note on ${jotting.player}`}
        className='mt-1 h-8 basis-full'
      />
    )
  return (
    <button
      type='button'
      onClick={() => setEditing(true)}
      aria-label={
        jotting.note
          ? `Edit note on ${jotting.player}: ${jotting.note}`
          : `Add a note on ${jotting.player}`
      }
      className={cn(
        'max-w-full min-w-0 rounded-sm py-0.5 text-start text-xs break-words hover:underline',
        !jotting.note && 'text-primary'
      )}
    >
      {jotting.note || 'Add note'}
    </button>
  )
}
