// The one chart system: how money is written, which colour does which job, how axes read, and how marks move.
// Every chart in the story and on the hub draws from here, so a figure looks the same wherever it appears.
import { useReducedMotion } from 'motion/react'
import { usd } from './wrapped/plan.js'

// Money, bank style. One rule per screen: story cards that carry the plan's own totals (worth, money, hub figures)
// write them exact ($36,961); projections and axes write them compact ($372K, $1.9M), because a projection is not exact.
export { usd }
export const compact = (v) => {
  const a = Math.abs(v), s = v < 0 ? '−' : ''
  return a >= 1e6 ? `${s}$${(a / 1e6).toFixed(1).replace(/\.0$/, '')}M` : a >= 1e3 ? `${s}$${Math.round(a / 1e3)}K` : `${s}$${Math.round(a)}`
}
export const minus = (v) => `−${usd(v)}` // money going out, with a true minus sign

// Colour roles, the same on both card backgrounds. Text never wears a data colour except the shortfall,
// which always comes with a word ("short", "runs out") so colour is never the only signal.
// Checked with the dataviz validator and WCAG contrast (ratios against the card background):
//   dark (navy #0b0f2e): white 18.7, white/70 text ~9, lavender 9.5, signal 7.0, neutral mark white/60 ~7 (the cost bars)
//   light (white): navy 18.7, navy/70 text ~7, brass-ink 5.3, signal-ink 5.9. The lavender as a mark on white is 2.0: use brass-ink.
// Brass and signal fail the colour-blind check as a pair (deutan ΔE 2.6), so they are never neighbours in one chart
// without a label and a different shape: left over and short never appear together; "runs out" is a labelled dot on the zero line.
export const ROLE = {
  dark: { own: 'var(--color-mist)', yours: 'var(--color-brass)', short: 'var(--color-signal)', neutral: 'rgb(var(--mist-rgb) / .6)', track: 'rgb(var(--mist-rgb) / .14)' },
  light: { own: 'var(--color-ink)', yours: 'var(--color-brass-ink)', short: 'var(--color-signal-ink)', neutral: 'rgb(var(--ink-rgb) / .5)', track: 'rgb(var(--ink-rgb) / .1)' },
}

// Axis and label text: 12px, the current text colour at 70% (7.4:1 on dark, 5.4:1 on light). Gridlines are 1px hairlines.
export const AXIS = { fontSize: 12, fill: 'currentColor', fillOpacity: 0.7 }
export const GRID = { stroke: 'currentColor', strokeOpacity: 0.16, strokeWidth: 1 }
export const NUM = { fontVariantNumeric: 'tabular-nums' }

// Clean axis ticks from 0 to at least `max`: 0, 1M, 2M... about `n` steps.
export function ticks(max, n = 3) {
  const raw = max / n, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p
  const step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, k) => k * step)
}

// Motion for charts: short (never more than 0.6s), and the end state at once when the reader asks for less motion.
// Figures are never behind a motion: values are drawn in place, only the marks grow.
export function useTween() {
  const calm = useReducedMotion()
  return (delay = 0, duration = 0.45) => (calm ? { duration: 0 } : { delay: Math.min(delay, 0.3), duration: Math.min(duration, 0.6), ease: 'easeOut' })
}

// A sparkline: one series as a 2px line with a dot at its end, on a hairline zero. Below zero it rests on zero.
// `mark`: the index of one point to ring, for the value labelled beside the line.
export function Spark({ values, w = 140, h = 32, color = 'currentColor', end = 'currentColor', mark }) {
  const hi = Math.max(...values, 1)
  const x = (k) => 2 + (k / (values.length - 1)) * (w - 6), y = (v) => h - 2 - (Math.max(v, 0) / hi) * (h - 6)
  const d = values.map((v, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)} ${y(v).toFixed(1)}`).join('')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} className="block max-w-full overflow-visible" aria-hidden>
      <line x1="0" x2={w} y1={h - 2} y2={h - 2} {...GRID} strokeOpacity=".3" />
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {mark != null && mark !== values.length - 1 && <circle cx={x(mark)} cy={y(values[mark])} r="3.5" fill="var(--color-mist)" stroke={color} strokeWidth="2" />}
      <circle cx={x(values.length - 1)} cy={y(values.at(-1))} r="4" fill={end} stroke="var(--color-mist)" strokeWidth="2" />
    </svg>
  )
}
