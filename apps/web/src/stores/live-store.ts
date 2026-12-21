import { create } from 'zustand'
import type { LiveStatus } from '@/lib/league/gateway'

/** Whether other people's changes arrive live or by polling. Set by useLiveUpdates. */
export const useLiveStore = create<{
  status: LiveStatus
  setStatus: (s: LiveStatus) => void
}>()((set) => ({
  status: 'connecting',
  setStatus: (status) => set({ status }),
}))
