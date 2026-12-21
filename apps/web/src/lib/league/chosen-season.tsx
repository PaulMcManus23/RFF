import { createContext, useContext } from 'react'

const ChosenSeason = createContext<number | undefined>(undefined)

/** Supplies the season the address names (none: the current season). Set by the signed-in layout. */
export function ChosenSeasonProvider({
  year,
  children,
}: {
  year: number | undefined
  children: React.ReactNode
}) {
  return <ChosenSeason.Provider value={year}>{children}</ChosenSeason.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useChosenSeason = () => useContext(ChosenSeason)
