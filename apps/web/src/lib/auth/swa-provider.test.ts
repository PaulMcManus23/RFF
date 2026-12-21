import { afterEach, describe, expect, it, vi } from 'vitest'
import { CURRENT_SEASON } from '@/lib/league/hooks'
import { NotLinkedError, swaProvider } from './swa-provider'

const reply = (status: number, body?: unknown) =>
  vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(
      new Response(body === undefined ? '' : JSON.stringify(body), { status })
    )

describe('Static Web Apps sign-in', () => {
  afterEach(() => vi.restoreAllMocks())

  it('restores the coach the API links the sign-in to for this season', async () => {
    reply(200, {
      email: 'alex@example.com',
      name: 'Alex S',
      isMember: true,
      seasons: [
        { year: CURRENT_SEASON - 1, coachId: 'old', isAdmin: false },
        { year: CURRENT_SEASON, coachId: 'alex', isAdmin: true },
      ],
    })

    await expect(swaProvider.restore()).resolves.toEqual({
      coachId: 'alex',
      name: 'Alex S',
      isAdmin: true,
      token: '',
    })
  })

  it('has no session when nobody is signed in', async () => {
    reply(401)

    await expect(swaProvider.restore()).resolves.toBeNull()
  })

  it('says so when the sign-in is not linked to a coach', async () => {
    reply(200, {
      email: 'new@example.com',
      name: 'New',
      isMember: false,
      seasons: [],
    })

    await expect(swaProvider.restore()).rejects.toBeInstanceOf(NotLinkedError)
  })
})
