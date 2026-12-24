import { create } from 'zustand'

const KEY = 'rff.form-minimum-games'

function load(): number | null {
  try {
    const saved = Number(localStorage.getItem(KEY))
    return Number.isInteger(saved) && saved > 0 ? saved : null
  } catch {
    return null
  }
}

/** The fewest games a coach wants before a player is ranked, remembered in this browser. Null until they choose. */
export const useFormStore = create<{ minimum: number | null; setMinimum: (games: number) => void }>()((set) => ({
  minimum: load(),
  setMinimum: (minimum) => {
    set({ minimum })
    try {
      localStorage.setItem(KEY, String(minimum))
    } catch {
      // storage unavailable (private mode): it lasts for this tab only
    }
  },
}))
