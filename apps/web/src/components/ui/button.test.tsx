import { Save } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { Button } from './button'

describe('a button that is saving', () => {
  it('swaps its icon for a spinner and cannot be pressed again', async () => {
    const { getByRole, container } = await render(
      <Button loading>
        <Save data-testid='icon' /> Save
      </Button>
    )
    const button = getByRole('button', { name: 'Save' })
    await expect.element(button).toBeDisabled()
    await expect.element(button).toHaveAttribute('aria-busy', 'true')
    expect(container.querySelector('.animate-spin')).not.toBeNull()
    expect(container.querySelector('[data-testid=icon]')).toBeNull()
  })

  it('puts a spinner before a label with no icon', async () => {
    const { getByRole, container } = await render(<Button loading>Continue</Button>)
    await expect.element(getByRole('button', { name: 'Continue' })).toBeDisabled()
    expect(container.querySelector('.animate-spin')).not.toBeNull()
  })

  it('shows its icon when not saving', async () => {
    const { getByRole, container } = await render(
      <Button>
        <Save data-testid='icon' /> Save
      </Button>
    )
    await expect.element(getByRole('button', { name: 'Save' })).toBeEnabled()
    expect(container.querySelector('.animate-spin')).toBeNull()
    expect(container.querySelector('[data-testid=icon]')).not.toBeNull()
  })
})
