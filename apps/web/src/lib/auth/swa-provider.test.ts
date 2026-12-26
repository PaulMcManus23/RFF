import { afterEach, describe, expect, it, vi } from 'vitest'
import { NotLinkedError } from './not-linked'
import { swaProvider } from './swa-provider'

const reply = (status: number, body?: unknown) =>
  vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(
      new Response(body === undefined ? '' : JSON.stringify(body), { status })
    )

describe('Static Web Apps sign-in', () => {
  afterEach(() => vi.restoreAllMocks())

  it('restores the coach the API links the sign-in to in each season', async () => {
    reply(200, {
      email: 'alex@example.com',
      name: 'Alex S',
      isMember: true,
      seasons: [
        { year: 2030, status: 'complete', coachId: 'old', isAdmin: false },
        { year: 2031, status: 'in-season', coachId: 'alex', isAdmin: true },
        { year: 2032, status: 'setup', isAdmin: true },
      ],
    })

    await expect(swaProvider.restore()).resolves.toEqual({
      coachId: 'alex',
      name: 'Alex S',
      isAdmin: true,
      token: '',
      seasons: [
        { year: 2030, coachId: 'old', isAdmin: false },
        { year: 2031, coachId: 'alex', isAdmin: true },
        { year: 2032, coachId: null, isAdmin: true },
      ],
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

    const refused = swaProvider.restore()
    await expect(refused).rejects.toBeInstanceOf(NotLinkedError)
    await expect(refused).rejects.toMatchObject({ email: 'new@example.com' })
  })
})
