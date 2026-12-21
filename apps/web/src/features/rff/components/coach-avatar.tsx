import { cn } from '@/lib/utils'

import { coachColour } from './coach-colours'

type Props = {
  name: string
  draftPosition: number
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

export function CoachAvatar({ name, draftPosition, size = 'md', className }: Props) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white',
        coachColour(draftPosition),
        size === 'sm' && 'size-6 text-[10px]',
        size === 'md' && 'size-8 text-xs',
        size === 'lg' && 'size-12 text-base',
        className
      )}
    >
      {name.slice(0, 2).toUpperCase()}
    </span>
  )
}

export function CoachName({
  name,
  draftPosition,
  className,
}: {
  name: string
  draftPosition: number
  className?: string
}) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <CoachAvatar name={name} draftPosition={draftPosition} size='sm' />
      <span className='font-medium'>{name}</span>
    </span>
  )
}
