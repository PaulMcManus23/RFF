import { useAuthStore } from '@/stores/auth-store'

/**
 * What every page's stories share: the page inside the app's layout, signed in as an admin who
 * coaches. The data is the fictional demo season (see .storybook/preview.tsx).
 */
export const pageStories = {
  parameters: { layout: 'fullscreen', app: true },
  beforeEach: () => {
    useAuthStore.setState({
      session: { coachId: 'alex', name: 'Alex', isAdmin: true, token: 'story' },
    })
  },
}
