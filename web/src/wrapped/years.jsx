// The plan's own yearly projection of what they have invested, drawn as one line that draws itself once.
// Below zero the plan's figures stop meaning savings, so the line rests on zero from the year it runs out, in the signal colour.
import { motion, useReducedMotion } from 'motion/react' // eslint-disable-line no-unused-vars -- used as <motion.path>, which this lint setup does not see

// Rounded labels for figures read from the series: $179K, $1.9M.
const money = (v) => v >= 1e6 ? `$${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M` : v >= 1e3 ? `$${Math.round(v / 1e3)}K` : `$${Math.round(v)}`

const W = 340, H = 330, TOP = 40, BASE = 290, L = 44, R = 8
const DRAW = 1.6 // seconds for the line to cross the chart

export function Years({ card }) {
  const calm = useReducedMotion()
  const s = card.series
  const y0 = s[0].year, y1 = s.at(-1).year
  const peak = s.reduce((a, b) => (b.invested > a.invested ? b : a))
  const x = (year) => L + ((year - y0) / (y1 - y0)) * (W - L - R)
  const y = (v) => TOP + (1 - Math.max(v, 0) / peak.invested) * (BASE - TOP)
  const at = (year) => s.find((d) => d.year === year)
  const ri = card.runs_out_year ? s.findIndex((d) => d.year === card.runs_out_year) : -1
  const live = ri < 0 ? s : s.slice(0, ri + 1)
  const line = live.map((d, k) => `${k ? 'L' : 'M'}${x(d.year).toFixed(1)} ${y(d.invested).toFixed(1)}`).join('')
  const area = `${line}L${x(live.at(-1).year).toFixed(1)} ${BASE}L${x(y0)} ${BASE}Z`
  // Milestones that share a year are one mark; two retirements in one year read "You both retire".
  const marks = Object.values(card.milestones.reduce((m, k) => {
    (m[k.year] ??= { year: k.year, labels: [] }).labels.push(k.label); return m
  }, {})).sort((a, b) => a.year - b.year)
    .map((m) => (m.labels.length > 1 && m.labels.every((l) => l.endsWith(' retires')) ? { ...m, labels: ['You both retire'] } : m))
  // Year labels on the axis: first and last year, then each milestone where it does not collide with one already placed.
  const ro = ri >= 0 && x(card.runs_out_year)
  const ticks = []
  for (const year of [y0, ...marks.map((m) => m.year), y1]) {
    if (ticks.every((t) => Math.abs(x(t) - x(year)) > 30) && !(ro && Math.abs(ro - x(year)) < 70)) ticks.push(year)
  }
  const anchor = (px) => (px > W * 0.72 ? 'end' : px < W * 0.28 ? 'start' : 'middle')
  const t = (delay, duration = 0.4) => (calm ? { duration: 0 } : { delay, duration, ease: 'easeOut' })
  const after = DRAW * 0.9 // labels arrive as the line finishes
  const px = x(peak.year), py = y(peak.invested)

  return (
    <>
      <h1 className="display text-[2.3rem]">{card.title}</h1>
      {card.said && <p className="mt-3 leading-relaxed">{card.said}</p>}
      <p className="mt-2 text-sm text-mist/70">What you have invested each year, as your plan projects it, in future dollars</p>
      <figure className="-mx-1 mt-5">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" role="img"
          aria-label={`Invested savings from ${y0} to ${y1}, peaking at ${money(peak.invested)} in ${peak.year}${card.runs_out_year ? `, running out in ${card.runs_out_year}` : ''}.`}>
          <defs>
            <linearGradient id="years-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--color-brass)" stopOpacity=".32" />
              <stop offset="1" stopColor="var(--color-brass)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <line x1={L} x2={W - R} y1={TOP} y2={TOP} stroke="currentColor" strokeOpacity=".15" strokeDasharray="2 4" />
          <text x={0} y={TOP + 4} fontSize="12" fill="currentColor" fillOpacity=".7">{money(peak.invested)}</text>
          <text x={0} y={BASE + 4} fontSize="12" fill="currentColor" fillOpacity=".7">$0</text>

          <motion.path d={area} fill="url(#years-fill)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t(DRAW * 0.6, 0.8)} />
          <motion.path d={line} stroke="var(--color-brass)" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" fill="none"
            initial={{ pathLength: calm ? 1 : 0 }} animate={{ pathLength: 1 }} transition={t(0.2, DRAW)} />
          {ro && <motion.path d={`M${ro} ${BASE}H${W - R}`} stroke="var(--color-signal)" strokeWidth="3" strokeLinecap="round"
            initial={{ pathLength: calm ? 1 : 0 }} animate={{ pathLength: 1 }} transition={t(0.2 + DRAW, 0.5)} />}

          <line x1={L} x2={W - R} y1={BASE} y2={BASE} stroke="currentColor" strokeOpacity=".4" />
          {marks.map((m) => <line key={m.year} x1={x(m.year)} x2={x(m.year)} y1={BASE} y2={BASE + 6} stroke="currentColor" strokeOpacity=".7" />)}
          {ticks.map((year) => <text key={year} x={x(year)} y={BASE + 22} textAnchor={anchor(x(year))} fontSize="12" fill="currentColor" fillOpacity=".7">{year}</text>)}

          <motion.g initial={{ opacity: calm ? 1 : 0 }} animate={{ opacity: 1 }} transition={t(after)}>
            {marks.map((m) => {
              const d = at(m.year)
              return d && <circle key={m.year} cx={x(m.year)} cy={y(d.invested)} r="3.5" fill="var(--color-ink)" stroke="currentColor" strokeWidth="1.5" />
            })}
            <circle cx={x(y0)} cy={y(s[0].invested)} r="4" fill="currentColor" />
            {/* below the point when there is room, so it clears the milestones that follow soon after today */}
            <text x={x(y0) + 8} y={BASE - y(s[0].invested) > 44 ? y(s[0].invested) + 22 : y(s[0].invested) - 10} fontSize="12" fill="currentColor">Today {money(s[0].invested)}</text>
            <circle cx={px} cy={py} r="4.5" fill="var(--color-brass)" />
            <text x={px} y={py - 12} textAnchor={anchor(px)} fontSize="13" fontWeight="600" fill="var(--color-brass)">{money(peak.invested)} in {peak.year}</text>
            {ro && <>
              <circle cx={ro} cy={BASE} r="5" fill="var(--color-signal)" />
              <line x1={ro} x2={ro} y1={BASE} y2={BASE + 8} stroke="var(--color-signal)" strokeWidth="1.5" />
              <text x={ro} y={BASE + 24} textAnchor={anchor(ro)} fontSize="13" fontWeight="600" fill="var(--color-signal)">Runs out in {card.runs_out_year}</text>
            </>}
          </motion.g>
        </svg>
      </figure>
      <ul className="mt-4 divide-y divide-current/15 border-y border-current/15 text-[0.9375rem]">
        {marks.map((m) => (
          <li key={m.year} className="grid grid-cols-[3.25rem_1fr] gap-3 py-2">
            <span className="tabular-nums text-mist/70">{m.year}</span><span>{m.labels.join(' and ')}</span>
          </li>
        ))}
      </ul>
    </>
  )
}
