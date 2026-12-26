import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { authProvider, NotLinkedError } from '@/lib/auth'
import { Route as Claim } from '@/routes/(auth)/claim'
import { Route as SignedIn } from '@/routes/_authenticated/route'
import { useAuthStore, type CoachSession } from '@/stores/auth-store'

const alex: CoachSession = { coachId: 'alex', name: 'Alex', isAdmin: false, token: '' }

/** A page behind the app's own sign-in check, with the sign-in and claim pages, without the rest of the app. */
async function openApp(at = '/') {
  const { beforeLoad, pendingComponent, pendingMs } = SignedIn.options
  const root = createRootRoute()
  const page = createRoute({
    getParentRoute: () => root,
    path: '/',
    beforeLoad: beforeLoad as unknown as (opts: object) => Promise<void>,
    pendingComponent,
    pendingMs,
    component: () => <h1>Ladder</h1>,
  })
  const signIn = createRoute({ getParentRoute: () => root, path: '/sign-in', component: () => <h1>Sign in</h1> })
  const claim = createRoute({
    getParentRoute: () => root,
    path: '/claim',
    beforeLoad: Claim.options.beforeLoad as unknown as (opts: object) => Promise<{ email: string }>,
    component: function Page() {
      const { email }: { email: string } = claim.useRouteContext()
      return <h1>Claim as {email}</h1>
    },
  })
  const router = createRouter({
    routeTree: root.addChildren([page, signIn, claim]),
    history: createMemoryHistory({ initialEntries: [at] }),
  })
  // The app's router type is registered globally; this one is only for the test.
  return render(<RouterProvider router={router as never} />)
}

/** The provider takes its time saying who's signed in, until the function returned is called. */
function slowProvider() {
  let answer: (session: CoachSession | null) => void = () => {}
  vi.spyOn(authProvider, 'restore').mockImplementation(() => new Promise((resolve) => (answer = resolve)))
  return (session: CoachSession | null) => answer(session)
}

// Test files share the browser's storage, so another file's sign-in may still be saved.
beforeEach(() => useAuthStore.getState().signOut())
afterEach(() => {
  vi.restoreAllMocks()
  useAuthStore.getState().signOut()
})

describe('opening the app with no saved sign-in', () => {
  it.each([
    ['the page', 'someone is', alex, 'Ladder'],
    ['the sign-in page', 'nobody is', null, 'Sign in'],
  ])("says it's checking, then shows %s when %s signed in", async (_page, _who, session, heading) => {
    const answer = slowProvider()
    const app = await openApp()
    const checking = app.getByText('Checking your sign-in.')
    await expect.element(checking).toBeVisible()
    answer(session)
    await expect.element(app.getByRole('heading', { name: heading })).toBeVisible()
    await expect.element(checking).not.toBeInTheDocument()
  })
})

describe('someone signed in who is not linked to a coach', () => {
  it('is asked which coach they are, whichever page they open', async () => {
    vi.spyOn(authProvider, 'restore').mockRejectedValue(new NotLinkedError('new@example.com'))
    const app = await openApp()
    await expect.element(app.getByRole('heading', { name: 'Claim as new@example.com' })).toBeVisible()
  })

  it.each([
    ['a coach goes to the league', alex, 'Ladder'],
    ['nobody signed in goes to sign in', null, 'Sign in'],
  ])('is the only one asked: %s', async (_, session, heading) => {
    vi.spyOn(authProvider, 'restore').mockResolvedValue(session)
    const app = await openApp('/claim')
    await expect.element(app.getByRole('heading', { name: heading })).toBeVisible()
  })
})
