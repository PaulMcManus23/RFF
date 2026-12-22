import { useEffect } from 'react'
import { useFullScreenStore } from '@/stores/full-screen-store'

/** Lets a page hide the sidebar and header. They come back when the page is left. */
export function useFullScreen() {
  const { on, setOn } = useFullScreenStore()
  useEffect(() => () => setOn(false), [setOn])
  return {
    on,
    toggle: () => setOn(!on),
    label: on ? 'Exit full screen' : 'Full screen',
  }
}
