import type { ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import { LoadError } from '../../components/load-error'
import type { PersonalView } from '../use-personal-view'

type Props = {
  personal: Pick<PersonalView, 'ready' | 'problem' | 'saved'>
  children: ReactNode
}

/** A coach's own planning once it has loaded, and whether their changes are saved. */
export function PersonalBody({ personal, children }: Props) {
  return (
    <>
      {personal.problem && (
        <div className='p-4'>
          <LoadError message={personal.problem} />
        </div>
      )}
      {!personal.ready && !personal.problem && (
        <div className='p-4' role='status' aria-label='Loading your wish list'>
          <Skeleton className='h-40' />
        </div>
      )}
      {personal.ready && (
        <>
          {children}
          <p
            role='status'
            className='border-t px-4 py-2 text-xs text-muted-foreground'
          >
            {personal.saved}
          </p>
        </>
      )}
    </>
  )
}
