import { Logo } from '@/assets/logo'

type AuthLayoutProps = {
  children: React.ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className='grid min-h-svh lg:grid-cols-2'>
      <div className='relative hidden overflow-hidden bg-primary text-primary-foreground lg:flex lg:flex-col lg:justify-between lg:p-12'>
        <svg
          aria-hidden
          viewBox='0 0 400 400'
          className='absolute -right-24 -bottom-24 size-[36rem] opacity-15'
          fill='none'
          stroke='currentColor'
          strokeWidth='3'
        >
          <ellipse cx='200' cy='200' rx='190' ry='130' />
          <ellipse cx='200' cy='200' rx='60' ry='60' />
          <path d='M200 70v260M60 200h280' />
          <rect x='170' y='170' width='60' height='60' />
        </svg>
        <div className='relative flex items-center gap-2 text-lg font-semibold'>
          <Logo className='size-7' /> RFF
        </div>
        <div className='relative max-w-md'>
          <p className='text-4xl leading-tight font-bold'>
            Every coach. One Enchilada Bowl.
          </p>
          <p className='mt-3 text-primary-foreground/80'>
            Ladder, lineups, scores and the money, without the spreadsheet.
          </p>
        </div>
      </div>
      <div className='flex items-center justify-center p-6'>
        <div className='w-full max-w-sm'>
          <div className='mb-6 flex items-center gap-2 lg:hidden'>
            <Logo className='size-7 text-primary' />
            <span className='text-xl font-semibold'>RFF</span>
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}
