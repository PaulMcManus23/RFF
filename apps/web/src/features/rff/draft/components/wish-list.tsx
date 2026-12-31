import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { GripVertical, UserPlus, X } from 'lucide-react'
import type { PoolPlayer } from '@/lib/rff/list-rules'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import type {
  AvailableWish,
  PersonalView,
  TakenWish,
} from '../use-personal-view'
import { PlayerJotting } from './player-jotting'
import { TagToggles } from './tag-toggles'

type Props = {
  wishes: PersonalView['wishes']
  canPick: boolean
  onChoose: (p: PoolPlayer) => void
}

/** The coach's wish list in priority order (drag to change it): who's left, then who's gone. */
export function WishList({ wishes, canPick, onChoose }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )
  // Screen readers hear names and places, not the keys players are sorted by.
  const wish = (key: string | number) =>
    wishes.available.find((w) => w.key === key)
  const place = (key: string | number | undefined) =>
    key === undefined ? '' : ` Number ${wish(key)?.rank}.`

  return (
    <>
      <div className='px-4 pb-2'>
        <p className='text-sm text-muted-foreground'>{wishes.summary}</p>
        {wishes.filters && (
          <div className='flex items-center gap-2 pt-2 text-sm text-muted-foreground'>
            Show
            <TagToggles
              label='Filter your wish list by position'
              toggles={wishes.filters.positions}
            />
            {/* Set apart: positions add to what's shown, smokies narrow it. */}
            <span aria-hidden className='h-5 w-px bg-border' />
            <TagToggles
              label='Filter your wish list to smokies'
              toggles={wishes.filters.smokies}
            />
            {wishes.clearFilter && (
              <Button
                variant='ghost'
                size='sm'
                className='h-7'
                onClick={wishes.clearFilter}
              >
                Clear
              </Button>
            )}
          </div>
        )}
      </div>
      <div className='min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pb-3'>
        {wishes.noMatches && (
          <p className='py-2 text-sm text-muted-foreground'>
            {wishes.noMatches}
          </p>
        )}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={({ active, over }) =>
            over && wishes.move(String(active.id), String(over.id))
          }
          accessibility={{
            screenReaderInstructions: {
              draggable:
                'Press space to pick up a player, the arrow keys to move them, space to drop them, or escape to cancel.',
            },
            announcements: {
              onDragStart: ({ active }) =>
                `Picked up ${wish(active.id)?.player}.${place(active.id)}`,
              onDragOver: ({ active, over }) =>
                `${wish(active.id)?.player}.${place(over?.id)}`,
              onDragEnd: ({ active, over }) =>
                `Dropped ${wish(active.id)?.player}.${place(over?.id)}`,
              onDragCancel: ({ active }) =>
                `${wish(active.id)?.player} is back where they were.`,
            },
          }}
        >
          <SortableContext
            items={wishes.available.map((w) => w.key)}
            strategy={verticalListSortingStrategy}
          >
            <ol className='divide-y'>
              {wishes.available.map((w) => (
                <AvailableRow
                  key={w.key}
                  wish={w}
                  canPick={canPick}
                  onChoose={onChoose}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
        {wishes.taken.length > 0 && (
          <>
            <h3 className='mt-3 border-t pt-3 text-xs font-medium text-muted-foreground'>
              Already drafted
            </h3>
            <ul className='divide-y'>
              {wishes.taken.map((w) => (
                <li key={w.key} className='py-1.5 ps-16'>
                  <div className='flex items-center gap-2'>
                    <WishDetail wish={w} taken />
                    <RemoveWish wish={w} />
                  </div>
                  <PlayerJotting jotting={w} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  )
}

function AvailableRow({
  wish,
  canPick,
  onChoose,
}: { wish: AvailableWish } & Pick<Props, 'canPick' | 'onChoose'>) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: wish.key })
  return (
    <li
      ref={setNodeRef}
      // Up and down only: sideways means nothing in a list.
      style={{
        transform: transform ? `translateY(${transform.y}px)` : undefined,
        transition,
      }}
      className={cn(
        'py-1.5',
        isDragging &&
          'relative z-10 rounded-md bg-background shadow-lg ring-1 ring-primary'
      )}
    >
      <div className='flex items-center gap-2'>
        <button
          type='button'
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          data-dragging={isDragging}
          aria-label={`Move ${wish.player}`}
          // touch-none: a finger on the handle drags the player instead of scrolling the list.
          className='flex h-10 w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-sm text-muted-foreground hover:text-foreground active:cursor-grabbing'
        >
          <GripVertical className='size-4' />
        </button>
        <span className='w-5 shrink-0 text-end text-sm text-muted-foreground tabular-nums'>
          {wish.rank}
        </span>
        <WishDetail wish={wish} />
        {canPick && (
          <Button
            size='sm'
            onClick={() => onChoose(wish.pick)}
            aria-label={`Draft ${wish.player} from your wish list`}
          >
            <UserPlus /> Draft
          </Button>
        )}
        <RemoveWish wish={wish} />
      </div>
      <PlayerJotting jotting={wish} className='ps-16' />
    </li>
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

function WishDetail({
  wish,
  taken = false,
}: {
  wish: TakenWish
  taken?: boolean
}) {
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
    </div>
  )
}
