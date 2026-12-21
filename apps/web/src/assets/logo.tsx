import { type SVGProps } from 'react'
import { cn } from '@/lib/utils'

/** A footy (Sherrin-style ball) mark. */
export function Logo({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox='0 0 24 24'
      xmlns='http://www.w3.org/2000/svg'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.8'
      strokeLinecap='round'
      className={cn('size-6', className)}
      {...props}
    >
      <title>RFF</title>
      <ellipse cx='12' cy='12' rx='10' ry='6.2' transform='rotate(-35 12 12)' />
      <path d='M8.6 15.4 15.4 8.6' />
      <path d='M10.4 11.2l2.4 2.4M11.8 9.8l2.4 2.4M9 12.6l2.4 2.4' />
    </svg>
  )
}
