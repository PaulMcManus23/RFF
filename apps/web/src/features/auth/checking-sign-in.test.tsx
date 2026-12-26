import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { authProvider } from '@/lib/auth'
import { Route as SignedIn } from '@/routes/_authenticated/route'
import { useAuthStore, type CoachSession } from '@/stores/auth-store'

const alex: CoachSession = { coachId: 'alex', name: 'Alex', isAdmin: false, token: '' }

/** A page behind the app's own sign-in check, and a sign-in page, without the rest of the app. */
async function openApp() {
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
  const router = createRouter({
    routeTree: root.addChildren([page, signIn]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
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

describe('opening the app with no saved sign-in', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    useAuthStore.getState().signOut()
  })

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
