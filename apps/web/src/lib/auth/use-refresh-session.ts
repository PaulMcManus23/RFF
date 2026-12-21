import { useEffect } from 'react'
import { refreshSession } from './index'

/** Refreshes the signed-in person's seasons and roles once per visit (see refreshSession). */
export function useRefreshSession() {
  useEffect(() => {
    void refreshSession()
  }, [])
}
