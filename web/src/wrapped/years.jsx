// The plan's own yearly projection of what they have invested, drawn as one line that draws itself once.
// Below zero the plan's figures stop meaning savings, so the line rests on zero from the year it runs out, in the signal colour.
import { motion, useReducedMotion } from 'motion/react' // eslint-disable-line no-unused-vars -- used as <motion.path>, which this lint setup does not see
import { compact as money, AXIS, GRID, ROLE, ticks as yTicks, useTween } from '../charts.jsx'

// A projection is not exact, so every figure on this card is compact: $372K, $1.9M.
const W = 340, H = 300, TOP = 34, BASE = 260, L = 44, R = 8
const DRAW = 0.6 // seconds for the line to cross the chart; the labels are there from the start

export function Years({ card, data }) {
  const calm = useReducedMotion()
  const t = useTween()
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
  const grid = yTicks(peak.invested).filter((v) => v > 0 && v <= peak.invested)
  const last = s.at(-1) // the plan's last year, labelled when the money lasts to it
  // The line is labelled where they retire, not at its peak: the peak can be decades later and reads like a promise.
  // Their own retirement when the plan has one for them, else the first in the plan.
  const retires = card.milestones.filter((m) => m.label.endsWith(' retires')).sort((a, b) => a.year - b.year)
  const ret = at((retires.find((m) => m.label === `${data?.person?.name} retires`) ?? retires[0])?.year)
  const rx = ret && x(ret.year), ry = ret && y(ret.invested)
  const climbs = ret && s.some((d) => d.year > ret.year && d.invested > ret.invested) // the line rises past it: label to the left, under the climb

  return (
    <>
      <h1 className="display text-[2.3rem]">{card.title}</h1>
      {card.said && <p className="mt-3 leading-relaxed">{card.said}</p>}
      <p className="mt-2 text-sm text-mist/70"><span className="font-semibold text-mist">Projection.</span> Your savings and investments, cash included, each year of your plan, in future dollars</p>
      <figure className="-mx-1 mt-5">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" role="img"
          aria-label={`Invested savings from ${y0} to ${y1}${ret ? `, ${money(ret.invested)} when you retire in ${ret.year}` : ''}${card.runs_out_year ? `, running out in ${card.runs_out_year}` : ''}.`}>
          <defs>
            <linearGradient id="years-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--color-brass)" stopOpacity=".16" />
              <stop offset="1" stopColor="var(--color-brass)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {/* hairline gridlines at clean steps; the zero line is the axis itself */}
          {grid.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} {...GRID} /><text x={0} y={y(v) + 4} {...AXIS}>{money(v)}</text></g>)}
          <text x={0} y={BASE + 4} {...AXIS}>$0</text>

          <motion.path d={area} fill="url(#years-fill)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t(0.1, DRAW)} />
          <motion.path d={line} stroke={ROLE.dark.yours} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" fill="none"
            initial={{ pathLength: calm ? 1 : 0 }} animate={{ pathLength: 1 }} transition={t(0, DRAW)} />
          <line x1={L} x2={W - R} y1={BASE} y2={BASE} stroke="currentColor" strokeOpacity=".5" />
          {ro && <path d={`M${ro} ${BASE}H${W - R}`} stroke={ROLE.dark.short} strokeWidth="3" strokeLinecap="round" />}

          {marks.map((m) => <line key={m.year} x1={x(m.year)} x2={x(m.year)} y1={BASE} y2={BASE + 6} stroke="currentColor" strokeOpacity=".7" />)}
          {ticks.map((year) => <text key={year} x={x(year)} y={BASE + 22} textAnchor={anchor(x(year))} {...AXIS}>{year}</text>)}

          <g>
            {/* milestones on the line: an open dot with a 2px ring, so it stays legible where it sits on the line */}
            {marks.map((m) => {
              const d = at(m.year)
              return d && <circle key={m.year} cx={x(m.year)} cy={y(d.invested)} r="4.5" fill="var(--color-ink)" stroke="currentColor" strokeWidth="2" />
            })}
            <circle cx={x(y0)} cy={y(s[0].invested)} r="4.5" fill="currentColor" stroke="var(--color-ink)" strokeWidth="2" />
            {/* below the point when there is room; otherwise above the line's highest point under the label, so it clears the milestones that follow soon after today */}
            <text x={x(y0) + 8} y={BASE - y(s[0].invested) > 44 ? y(s[0].invested) + 22 : Math.min(...s.filter((d) => x(d.year) < x(y0) + 84).map((d) => y(d.invested))) - 12} fontSize="12.5" fill="currentColor">Today: {money(s[0].invested)}</text>
            {ret && <>
              <circle cx={rx} cy={ry} r="5.5" fill={ROLE.dark.yours} stroke="var(--color-ink)" strokeWidth="2" />
              <text x={climbs ? rx - 9 : rx} y={climbs ? ry - 4 : ry - 13} textAnchor={climbs ? 'end' : anchor(rx)} fontSize="13" fontWeight="600" fill={ROLE.dark.yours}>
                {money(ret.invested)} when you retire
              </text>
            </>}
            {/* the end of the plan, quietly: where the projection lands when the money lasts */}
            {!ro && last.year !== ret?.year && <>
              <circle cx={x(last.year)} cy={y(last.invested)} r="4.5" fill="currentColor" stroke="var(--color-ink)" strokeWidth="2" />
              <text x={x(last.year)} y={y(last.invested) - 11} textAnchor="end" fontSize="12.5" fill="currentColor">{last.year}: {money(last.invested)}</text>
            </>}
            {ro && <>
              <circle cx={ro} cy={BASE} r="5.5" fill={ROLE.dark.short} stroke="var(--color-ink)" strokeWidth="2" />
              <line x1={ro} x2={ro} y1={BASE} y2={BASE + 8} stroke={ROLE.dark.short} strokeWidth="1.5" />
              <text x={ro} y={BASE + 24} textAnchor={anchor(ro)} fontSize="13" fontWeight="600" fill={ROLE.dark.short}>Runs out in {card.runs_out_year}</text>
            </>}
          </g>
        </svg>
      </figure>
      {/* the milestones the open dots mark, as one compact key, so the chart keeps its room above the buttons */}
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-current/15 pt-2.5 text-[0.9375rem]">
        {marks.map((m) => (
          <li key={m.year} className="flex items-baseline gap-1.5">
            <span className="tabular-nums text-mist/70">{m.year}</span><span>{m.labels.join(' and ')}</span>
          </li>
        ))}
      </ul>
    </>
  )
}
