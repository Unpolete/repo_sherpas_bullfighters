// Small readers of the story JSON shared by the cards and the story frame.

// Figures from the plan as dollars with commas: 350000 -> $350,000. Only the display changes, never the figure.
export const usd = (n) => `$${Math.abs(n).toLocaleString('en-US')}`

// The two uses of the money, worded for the worry they picked when the plan has a version for it.
export const pathsFor = (card, worry) => card?.by_worry?.[worry.id] ?? card?.paths ?? []
