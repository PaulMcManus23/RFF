import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useSeasonSwitcher, type SeasonStep } from './use-season-switcher'

/** Back and forward a season, under the season switcher. Hidden when the sidebar is only icons. */
export function SeasonSteps() {
  const { steps, goTo } = useSeasonSwitcher()
  if (!steps) return null
  return (
    <div className='flex justify-between group-data-[collapsible=icon]:hidden'>
      <StepButton step={steps.back} onClick={goTo(steps.back)}>
        <ChevronLeft className='rtl:rotate-180' />
        {steps.back.label}
      </StepButton>
      <StepButton step={steps.forward} onClick={goTo(steps.forward)}>
        {steps.forward.label}
        <ChevronRight className='rtl:rotate-180' />
      </StepButton>
    </div>
  )
}

type StepButtonProps = { step: SeasonStep; onClick?: () => void; children: React.ReactNode }

function StepButton({ step, onClick, children }: StepButtonProps) {
  return (
    <Button
      variant='ghost'
      size='sm'
      className='text-muted-foreground tabular-nums'
      aria-label={step.hint}
      title={step.hint}
      disabled={!onClick}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}
