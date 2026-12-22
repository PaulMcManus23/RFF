import { cn } from '@/lib/utils'

type MainProps = React.HTMLAttributes<HTMLElement> & {
  fixed?: boolean
  fluid?: boolean
  /** On a wide screen, take the height left in the window; the page's panels scroll, not the page. */
  fit?: boolean
  ref?: React.Ref<HTMLElement>
}

export function Main({ fixed, fit, className, fluid, ...props }: MainProps) {
  return (
    <main
      data-layout={fixed ? 'fixed' : fit ? 'fit' : 'auto'}
      className={cn(
        'px-4 py-6',

        // If layout is fixed, make the main container flex and grow
        fixed && 'flex grow flex-col overflow-hidden',
        fit && 'min-w-0 flex-1 xl:flex xl:min-h-0 xl:flex-col',

        // If layout is not fluid, set the max-width
        !fluid &&
          '@7xl/content:mx-auto @7xl/content:w-full @7xl/content:max-w-7xl',
        className
      )}
      {...props}
    />
  )
}
