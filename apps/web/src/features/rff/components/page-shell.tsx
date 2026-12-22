import { ConfigDrawer } from '@/components/config-drawer'
import { RefreshButton } from '@/components/refresh-button'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { Skeleton } from '@/components/ui/skeleton'
import { LoadError } from './load-error'

type Props = {
  title: string
  description?: React.ReactNode
  actions?: React.ReactNode
  loading?: boolean
  error?: unknown
  children?: React.ReactNode
}

export function PageShell({ title, description, actions, loading, error, children }: Props) {
  return (
    <>
      <Header fixed>
        <Search placeholder='Go to…' />
        <div className='ms-auto flex items-center gap-2'>
          <RefreshButton />
          <ThemeSwitch />
          <ConfigDrawer />
        </div>
      </Header>
      <Main>
        <div className='mb-6 flex flex-wrap items-end justify-between gap-3'>
          <div>
            <h1 className='text-2xl font-bold tracking-tight sm:text-3xl'>{title}</h1>
            {description && <p className='mt-1 text-muted-foreground'>{description}</p>}
          </div>
          {actions}
        </div>
        {error ? (
          <LoadError message={error instanceof Error ? error.message : 'Could not load the season.'} />
        ) : loading ? (
          <div className='grid gap-4'>
            <Skeleton className='h-28' />
            <Skeleton className='h-96' />
          </div>
        ) : (
          children
        )}
      </Main>
    </>
  )
}
