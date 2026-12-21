import type { Coach } from '@/lib/rff/types'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type Props = { coaches: Coach[]; value: string; onChange: (id: string) => void; className?: string }

export function CoachSelect({ coaches, value, onChange, className = 'w-40' }: Props) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={className} aria-label='Coach'>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {coaches.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {c.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
