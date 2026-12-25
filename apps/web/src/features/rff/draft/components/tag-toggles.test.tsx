import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { TagToggles } from './tag-toggles'

describe('TagToggles', () => {
  it('says what a button means in a tooltip, and still toggles', async () => {
    const toggle = vi.fn()
    const { getByRole } = await render(
      <TagToggles
        label='Tags for Ash'
        toggles={[
          {
            code: 'F',
            name: 'Forward',
            tip: 'Could play forward',
            on: false,
            toggle,
          },
        ]}
      />
    )
    const button = getByRole('button', { name: 'Forward' })
    await userEvent.hover(button)
    await expect
      .element(getByRole('tooltip'))
      .toHaveTextContent('Could play forward')
    await userEvent.click(button)
    expect(toggle).toHaveBeenCalledOnce()
  })
})
