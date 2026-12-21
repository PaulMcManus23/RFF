import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { handleServerError } from './handle-server-error'

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

describe('handleServerError', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows the error message', () => {
    handleServerError(new Error('Round is locked'))
    expect(toast.error).toHaveBeenCalledWith('Round is locked')
  })

  it('falls back to a generic message', () => {
    handleServerError({})
    expect(toast.error).toHaveBeenCalledWith('Something went wrong.')
  })
})
