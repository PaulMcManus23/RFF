// One stable colour per coach, by draft slot, so a coach reads the same on every screen.
const palette = [
  'bg-rose-600',
  'bg-sky-600',
  'bg-amber-500',
  'bg-emerald-600',
  'bg-violet-600',
  'bg-orange-600',
  'bg-teal-600',
  'bg-fuchsia-600',
]

// Literal class names so Tailwind generates them.
const borders = [
  'border-rose-600',
  'border-sky-600',
  'border-amber-500',
  'border-emerald-600',
  'border-violet-600',
  'border-orange-600',
  'border-teal-600',
  'border-fuchsia-600',
]

export function coachColour(draftPosition: number) {
  return palette[(draftPosition - 1) % palette.length]
}

export function coachBorder(draftPosition: number) {
  return borders[(draftPosition - 1) % borders.length]
}
