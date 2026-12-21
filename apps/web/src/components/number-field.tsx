import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type Props = {
  id: string
  label?: string
  value: number
  onChange: (value: number) => void
  /** Unit shown inside the field, e.g. '$' or '%'. */
  suffix?: string
}

/** Shared UI control: a labelled number input that reports numbers, not strings. */
export function NumberField({ id, label, value, onChange, suffix }: Props) {
  return (
    <div className='grid gap-1.5'>
      {label && <Label htmlFor={id}>{label}</Label>}
      <div className='relative'>
        <Input
          id={id}
          type='number'
          min={0}
          inputMode='numeric'
          value={value}
          aria-label={label ? undefined : id}
          onChange={(e) => onChange(e.target.valueAsNumber || 0)}
          className={suffix ? 'pe-9' : undefined}
        />
        {suffix && (
          <span className='pointer-events-none absolute inset-y-0 end-3 flex items-center text-sm text-muted-foreground'>
            {suffix}
          </span>
        )}
      </div>
    </div>
  )
}
