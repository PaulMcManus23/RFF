import { afterEach, describe, expect, it } from 'vitest'
import { act } from 'react'
import { toast } from 'sonner'
import { render } from 'vitest-browser-react'
import { WakingUpNotice } from '@/components/waking-up-notice'
import { Toaster } from '@/components/ui/sonner'
import { useSlowRequests } from './slow-requests'

const slow = (n: number) => act(() => useSlowRequests.setState({ slow: n }))

describe('the waking up notice', () => {
  afterEach(() => {
    useSlowRequests.setState({ slow: 0 })
    toast.dismiss()
  })

  it('can be dismissed, and stays away until the next wait', async () => {
    const page = await render(
      <>
        <Toaster />
        <WakingUpNotice />
      </>
    )
    const notice = page.getByText('Waking up RFF…')
    slow(1)
    await expect.element(notice).toBeVisible()
    // Clicked directly: the toast sits outside the test page's small window.
    act(() => (page.getByRole('button', { name: 'Dismiss' }).element() as HTMLElement).click())
    await expect.element(notice).not.toBeInTheDocument()

    // Another call joins the same wait.
    slow(2)
    await new Promise((r) => setTimeout(r, 300))
    await expect.element(notice).not.toBeInTheDocument()

    slow(0)
    slow(1)
    await expect.element(notice).toBeVisible()
    slow(0)
    await expect.element(notice).not.toBeInTheDocument()
  })
})
