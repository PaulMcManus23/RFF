import { type ComponentProps } from 'react'
import { cn } from '@/lib/utils'
import mark from './rff-mark.svg'

/**
 * The RFF mark: an interlocked RFF woven through a footy. Drawn in the text colour
 * (the SVG is a mask), so set it with `text-*`. Regenerate the art with `pnpm icons`.
 */
export function Logo({ className, style, ...props }: ComponentProps<'span'>) {
  return (
    <span
      role='img'
      aria-label='RFF'
      className={cn('inline-block size-6 shrink-0 bg-current', className)}
      style={{
        maskImage: `url("${mark}")`,
        maskSize: 'contain',
        maskRepeat: 'no-repeat',
        maskPosition: 'center',
        ...style,
      }}
      {...props}
    />
  )
}
