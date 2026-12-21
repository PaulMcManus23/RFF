import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type Props = {
  title: string
  value: React.ReactNode
  detail?: React.ReactNode
  icon?: React.ElementType
}

export function StatCard({ title, value, detail, icon: Icon }: Props) {
  return (
    <Card className='gap-1 py-4 sm:gap-2 sm:py-6'>
      <CardHeader className='flex flex-row items-center justify-between px-4 pb-0 sm:px-6'>
        <CardTitle className='text-sm font-medium text-muted-foreground'>{title}</CardTitle>
        {Icon && <Icon className='size-4 text-muted-foreground' />}
      </CardHeader>
      <CardContent className='px-4 sm:px-6'>
        <div className='truncate text-xl font-bold sm:text-2xl'>{value}</div>
        {detail && <p className='line-clamp-2 text-xs text-muted-foreground'>{detail}</p>}
      </CardContent>
    </Card>
  )
}
