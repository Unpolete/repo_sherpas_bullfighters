// Small readers of the story JSON shared by the cards and the story frame.

// Figures from the plan as dollars with commas: 350000 -> $350,000. Only the display changes, never the figure.
export const usd = (n) => `$${Math.abs(n).toLocaleString('en-US')}`

// The two uses of the money, worded for the worry they picked when the plan has a version for it.
export const pathsFor = (card, worry) => card?.by_worry?.[worry.id] ?? card?.paths ?? []

// The cards the story shows, in order, always ending on the closing card. The goals card has no card of its own
// (the years chart and the hub carry it). Keep in step with SKY in Story.jsx.
const SHOWN = new Set(['worth', 'money', 'worry', 'how', 'years', 'tension', 'step', 'gain', 'couple', 'end'])
export const storyCards = (all) => {
  const known = all.filter((c) => SHOWN.has(c.type))
  return known.some((c) => c.type === 'end') ? known : [...known, { type: 'end' }]
}
