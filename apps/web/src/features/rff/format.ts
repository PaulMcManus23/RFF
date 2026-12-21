// Number formatting shared by the view-model hooks (en-AU: the league is in Australia).

/** Whole Australian dollars: $1,250. */
export const aud = (n: number) =>
  n.toLocaleString('en-AU', { style: 'currency', currency: 'AUD', maximumFractionDigits: 0 })

const ordinals = ['1st', '2nd', '3rd']
/** 1st, 2nd, 3rd, 4th … */
export const ordinal = (i: number) => ordinals[i] ?? `${i + 1}th`

/** A share as a percentage: 0.6 → 60%. */
export const percent = (share: number) => `${Math.round(share * 100)}%`
