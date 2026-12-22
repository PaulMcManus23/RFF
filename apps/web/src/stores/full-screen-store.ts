import { create } from 'zustand'

/** Whether the page has the window to itself: the layout hides its sidebar and header. */
export const useFullScreenStore = create<{
  on: boolean
  setOn: (on: boolean) => void
}>()((set) => ({
  on: false,
  setOn: (on) => set({ on }),
}))
