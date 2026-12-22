import { useFullScreenStore } from '@/stores/full-screen-store'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { RefreshButton } from '@/components/refresh-button'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { LoadError } from './load-error'

type Props = {
  title: string
  description?: React.ReactNode
  actions?: React.ReactNode
  loading?: boolean
  error?: unknown
  /** Use the whole width and, on a wide screen, fit the window's height (see Main). */
  fit?: boolean
  /** Panels down the sides of the page, under the header. Only with fit. */
  left?: React.ReactNode
  right?: React.ReactNode
  children?: React.ReactNode
}

export function PageShell({
  title,
  description,
  actions,
  loading,
  error,
  fit = false,
  left,
  right,
  children,
}: Props) {
  const fullScreen = useFullScreenStore((s) => s.on)
  const main = (
    <Main fit={fit} fluid={fit}>
      <div className='mb-6 flex flex-wrap items-end justify-between gap-3'>
        <div>
          <h1 className='text-2xl font-bold tracking-tight sm:text-3xl'>
            {title}
          </h1>
          {description && (
            <p className='mt-1 text-muted-foreground'>{description}</p>
          )}
        </div>
        {actions}
      </div>
      {error ? (
        <LoadError
          message={
            error instanceof Error
              ? error.message
              : 'Could not load the season.'
          }
        />
      ) : loading ? (
        <div className='grid gap-4'>
          <Skeleton className='h-28' />
          <Skeleton className='h-96' />
        </div>
      ) : (
        children
      )}
    </Main>
  )
  return (
    <>
      {!fullScreen && (
        <Header fixed>
          <Search placeholder='Go to…' />
          <div className='ms-auto flex items-center gap-2'>
            <RefreshButton />
            <ThemeSwitch />
            <ConfigDrawer />
          </div>
        </Header>
      )}
      {fit ? (
        <div className='flex min-h-0 flex-1'>
          {left}
          {main}
          {right}
        </div>
      ) : (
        main
      )}
    </>
  )
}
