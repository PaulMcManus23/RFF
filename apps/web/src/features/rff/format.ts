// Number formatting shared by the view-model hooks (en-AU: the league is in Australia).

/** Whole Australian dollars: $1,250. */
export const aud = (n: number) =>
  n.toLocaleString('en-AU', { style: 'currency', currency: 'AUD', maximumFractionDigits: 0 })

const ordinals = ['1st', '2nd', '3rd']
/** 1st, 2nd, 3rd, 4th … */
export const ordinal = (i: number) => ordinals[i] ?? `${i + 1}th`

/** 1 game, 2 games. */
export const countOf = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** "Alex", "Alex and Billie", "Alex, Billie and Casey". */
export const listOf = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

/** A share as a percentage: 0.6 → 60%. */
export const percent = (share: number) => `${Math.round(share * 100)}%`

/** A lockout time as coaches read it, in their own time zone: "Thu, 12 Mar, 7:40 pm". */
export const lockoutLabel = (iso: string) =>
  new Intl.DateTimeFormat('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

const time = new Intl.DateTimeFormat('en-AU', { hour: 'numeric', minute: '2-digit' })
const day = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short' })
const dayAndYear = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })

/** When something happened, in the reader's time zone: "today, 2:10 pm", "yesterday, 9:00 am", "12 Mar". */
export function whenLabel(iso: string, now: Date): string {
  const at = new Date(iso)
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (at.toDateString() === now.toDateString()) return `today, ${time.format(at)}`
  if (at.toDateString() === yesterday.toDateString()) return `yesterday, ${time.format(at)}`
  return (at.getFullYear() === now.getFullYear() ? day : dayAndYear).format(at)
}
